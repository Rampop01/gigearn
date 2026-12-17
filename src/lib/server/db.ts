import "server-only";
import path from "node:path";
import { mkdirSync } from "node:fs";
import { seedIfEmpty } from "./seed";

/*
  GigEarn storage: Postgres.
  - Hosted: DATABASE_URL points at a Postgres server (we use Neon's free tier).
  - Local, with no DATABASE_URL: PGlite, a full Postgres compiled to WASM that keeps its files
    in ./data/pg (git-ignored), so the app runs with no database to install.
  Both are the same Postgres, so the SQL below runs unchanged on either.

  Queries use ? placeholders, turned into $1, $2... here. Times are milliseconds since 1970
  (BIGINT), read back as plain numbers.
*/

type Param = string | number | boolean | null;
type Driver = {
  query(text: string, params: Param[]): Promise<{ rows: Record<string, unknown>[]; changed: number }>;
  script(text: string): Promise<void>;
};

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS studies (
    id TEXT PRIMARY KEY,
    owner TEXT NOT NULL,
    kind TEXT NOT NULL,                       -- survey | external | job
    title TEXT NOT NULL,
    org TEXT NOT NULL,
    summary TEXT NOT NULL DEFAULT '',
    tag TEXT NOT NULL DEFAULT '',
    dye TEXT NOT NULL,
    reward DOUBLE PRECISION NOT NULL,         -- CKB per approved submission
    places INTEGER NOT NULL,
    minutes INTEGER NOT NULL,
    questions TEXT,                           -- JSON (survey)
    external_url TEXT,                        -- external survey link
    completion_code TEXT,                     -- shown at the end of the external survey
    brief TEXT,                               -- job instructions
    deliverable TEXT,                         -- job proof: text | link | image
    criteria TEXT,                            -- what makes a submission acceptable
    review_mode TEXT NOT NULL DEFAULT 'auto', -- auto | manual
    on_fail TEXT NOT NULL DEFAULT 'hold',     -- a failed check: hold for the researcher, or reject
    status TEXT NOT NULL DEFAULT 'live',      -- draft | live | closed
    funded INTEGER NOT NULL DEFAULT 0,
    fund_tx TEXT UNIQUE,                      -- the researcher's on-chain payment
    fund_ckb DOUBLE PRECISION,
    fund_from TEXT,
    funded_at BIGINT,
    created_at BIGINT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS submissions (
    id TEXT PRIMARY KEY,
    study_id TEXT NOT NULL,
    worker TEXT NOT NULL,
    status TEXT NOT NULL,                     -- started | approved | review | rejected
    answers TEXT,                             -- JSON
    code TEXT,
    proof TEXT,
    checks TEXT,                              -- JSON array of check results
    reason TEXT,
    started_at BIGINT NOT NULL,
    submitted_at BIGINT,
    UNIQUE (study_id, worker)
  );
  CREATE TABLE IF NOT EXISTS payouts (
    id TEXT PRIMARY KEY,
    submission_id TEXT NOT NULL UNIQUE,
    worker TEXT NOT NULL,
    study_id TEXT NOT NULL,
    amount DOUBLE PRECISION NOT NULL,
    status TEXT NOT NULL,                     -- queued | sent | succeeded | failed
    payment_hash TEXT,
    seconds DOUBLE PRECISION,
    simulated INTEGER NOT NULL DEFAULT 1,
    attempts INTEGER NOT NULL DEFAULT 0,
    error TEXT,
    paid_at BIGINT,
    created_at BIGINT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS payouts_worker ON payouts (worker, status);
  -- each worker's browser Fiber node, and how far its payout channel has got
  CREATE TABLE IF NOT EXISTS wallets (
    uid TEXT PRIMARY KEY,
    pubkey TEXT NOT NULL UNIQUE,
    address TEXT NOT NULL,
    stage TEXT NOT NULL DEFAULT 'new',        -- new | funding | opening | ready
    starter_at BIGINT,                        -- last time the treasury sent starter CKB
    starter_tx TEXT,
    opened_at BIGINT,                         -- last time the hub asked to open a channel
    updated_at BIGINT NOT NULL
  );
  -- a researcher reporting a worker over one submission
  CREATE TABLE IF NOT EXISTS reports (
    id TEXT PRIMARY KEY,
    submission_id TEXT NOT NULL UNIQUE,
    worker TEXT NOT NULL,
    owner TEXT NOT NULL,                      -- the researcher who reported
    study_id TEXT NOT NULL,
    reason TEXT NOT NULL,                     -- bot | copied | fake | abuse | other
    note TEXT,
    created_at BIGINT NOT NULL
  );
  -- refunding unused budget when a funded project closes
  ALTER TABLE studies ADD COLUMN IF NOT EXISTS refund_ckb DOUBLE PRECISION;
  ALTER TABLE studies ADD COLUMN IF NOT EXISTS refund_tx TEXT;
  ALTER TABLE studies ADD COLUMN IF NOT EXISTS refunded_at BIGINT;   -- set when a refund is claimed, before it is sent
  ALTER TABLE studies ADD COLUMN IF NOT EXISTS refund_note TEXT;
  -- a worker asking the researcher to look again at a held or rejected submission (once each)
  ALTER TABLE submissions ADD COLUMN IF NOT EXISTS appeal TEXT;            -- the worker's message
  ALTER TABLE submissions ADD COLUMN IF NOT EXISTS appeal_at BIGINT;
  ALTER TABLE submissions ADD COLUMN IF NOT EXISTS appeal_reply TEXT;      -- the researcher's answer, if they kept the rejection
  ALTER TABLE submissions ADD COLUMN IF NOT EXISTS appeal_done_at BIGINT;
  -- JoyID sign-in: one account per JoyID address
  CREATE TABLE IF NOT EXISTS accounts (
    uid TEXT PRIMARY KEY,                     -- a_ + 24 hex characters
    address TEXT NOT NULL UNIQUE,
    created_at BIGINT NOT NULL,
    seen_at BIGINT NOT NULL
  );
  -- anonymous browser ids whose history moved to an account at sign-in
  CREATE TABLE IF NOT EXISTS adopted (
    anon TEXT PRIMARY KEY,
    uid TEXT NOT NULL,
    at BIGINT NOT NULL
  );
  -- every browser node a user has earned with. wallets holds only the current one; an older
  -- node's channel keeps its money until that browser cashes out, so we remember it here.
  CREATE TABLE IF NOT EXISTS wallet_nodes (
    pubkey TEXT PRIMARY KEY,
    uid TEXT NOT NULL,
    seen_at BIGINT NOT NULL
  );
  -- cream projects vanished on the light theme; they now take indigo
  UPDATE studies SET dye = '#4a86e8' WHERE dye = '#f4ead5';
  INSERT INTO wallet_nodes (pubkey, uid, seen_at) SELECT pubkey, uid, updated_at FROM wallets ON CONFLICT DO NOTHING;
  -- in-app notifications. key makes each event notify once (e.g. paid:<payout id>)
  CREATE TABLE IF NOT EXISTS notifications (
    id TEXT PRIMARY KEY,
    uid TEXT NOT NULL,
    key TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    body TEXT,
    href TEXT,
    read_at BIGINT,
    created_at BIGINT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS notifications_uid ON notifications (uid, created_at);
  -- workers who want their earnings paid to a Nigerian bank account in naira (not built yet):
  -- the bank's name only, never an account number
  CREATE TABLE IF NOT EXISTS naira_waitlist (
    uid TEXT PRIMARY KEY,
    bank TEXT,
    earned_ckb DOUBLE PRECISION,
    at BIGINT NOT NULL
  );
  -- a worker moving earnings out of their channel to a CKB address of their own
  CREATE TABLE IF NOT EXISTS cashouts (
    id TEXT PRIMARY KEY,
    uid TEXT NOT NULL,
    channel_id TEXT NOT NULL,
    to_address TEXT NOT NULL,
    amount DOUBLE PRECISION NOT NULL,         -- CKB sent to to_address
    status TEXT NOT NULL,                     -- closing | sending | sent | failed
    close_tx TEXT,                            -- the channel's closing transaction
    send_tx TEXT,                             -- the transfer to to_address
    error TEXT,
    created_at BIGINT NOT NULL,
    updated_at BIGINT NOT NULL
  );
`;

// Postgres sends BIGINT and COUNT(*) as int8, which drivers read as strings by default.
// Every int8 here is a count or a millisecond time, well inside a JS number.
const INT8 = 20;

async function hosted(url: string): Promise<Driver> {
  const { default: postgres } = await import("postgres");
  const sql = postgres(url, {
    max: 5,
    prepare: false, // works through a connection pooler too (Neon's -pooler URLs)
    onnotice: () => {},
    types: { int8: { to: INT8, from: [INT8], serialize: (x: number) => String(x), parse: (x: string) => Number(x) } },
  });
  return {
    async query(text, params) {
      const r = await sql.unsafe(text, params as never[]);
      return { rows: r as unknown as Record<string, unknown>[], changed: r.count ?? 0 };
    },
    async script(text) {
      await sql.unsafe(text);
    },
  };
}

async function local(): Promise<Driver> {
  const { PGlite } = await import("@electric-sql/pglite");
  const dir = path.join(process.cwd(), "data", "pg");
  mkdirSync(dir, { recursive: true });
  const pg = await PGlite.create(dir, { parsers: { [INT8]: (x: string) => Number(x) } });
  return {
    async query(text, params) {
      const r = await pg.query<Record<string, unknown>>(text, params);
      return { rows: r.rows, changed: r.affectedRows ?? 0 };
    },
    async script(text) {
      await pg.exec(text);
    },
  };
}

/** ? placeholders become $1, $2... (none of our SQL has a literal question mark). */
function numbered(text: string) {
  let n = 0;
  return text.replace(/\?/g, () => "$" + ++n);
}

const norm = (params: unknown[]) => params.map((p) => (p === undefined ? null : (p as Param)));

export type Db = {
  /** All rows. */
  all<T = Record<string, unknown>>(text: string, ...params: unknown[]): Promise<T[]>;
  /** The first row, or undefined. */
  get<T = Record<string, unknown>>(text: string, ...params: unknown[]): Promise<T | undefined>;
  /** Run a write; returns how many rows it changed. */
  run(text: string, ...params: unknown[]): Promise<number>;
};

function helpers(d: () => Promise<Driver>): Db {
  async function all<T>(text: string, ...params: unknown[]) {
    return (await (await d()).query(numbered(text), norm(params))).rows as T[];
  }
  return {
    all,
    get: async <T,>(text: string, ...params: unknown[]) => (await all<T>(text, ...params))[0],
    run: async (text, ...params) => (await (await d()).query(numbered(text), norm(params))).changed,
  };
}

const g = globalThis as unknown as { __gigearnDb?: Promise<Driver> };

function driver(): Promise<Driver> {
  g.__gigearnDb ??= (async () => {
    const url = process.env.DATABASE_URL;
    const d = url ? await hosted(url) : await local();
    await d.script(SCHEMA);
    await seedIfEmpty(helpers(async () => d));
    return d;
  })().catch((e) => {
    g.__gigearnDb = undefined; // try again on the next request
    throw e;
  });
  return g.__gigearnDb;
}

export const { all, get, run } = helpers(driver);

const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"; // Crockford base32: no I, L, O, U

export function randomCode(len: number): string {
  const bytes = crypto.getRandomValues(new Uint8Array(len));
  return Array.from(bytes, (b) => ALPHABET[b % 32]).join("");
}

/** Public project ID, e.g. GE-7K3Q9. */
export const newStudyId = () => `GE-${randomCode(5)}`;
/** Completion code researchers put on the last page of an external survey, e.g. 4F2Q-9KX7. */
export const newCompletionCode = () => `${randomCode(4)}-${randomCode(4)}`;
export const newId = (p: string) => `${p}_${randomCode(12)}`;
