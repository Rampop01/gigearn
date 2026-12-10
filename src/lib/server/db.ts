import "server-only";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { seedIfEmpty } from "./seed";

/*
  GigEarn storage: one SQLite file (Node's built-in node:sqlite), no external service.
  Lives in ./data (git-ignored).
*/

const g = globalThis as unknown as { __gigearnDb?: DatabaseSync };

export function db(): DatabaseSync {
  if (g.__gigearnDb) return g.__gigearnDb;
  const dir = path.join(process.cwd(), "data");
  mkdirSync(dir, { recursive: true });
  const d = new DatabaseSync(path.join(dir, "gigearn.db"));
  d.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS studies (
      id TEXT PRIMARY KEY,
      owner TEXT NOT NULL,
      kind TEXT NOT NULL,              -- survey | external | job
      title TEXT NOT NULL,
      org TEXT NOT NULL,
      summary TEXT NOT NULL DEFAULT '',
      tag TEXT NOT NULL DEFAULT '',
      dye TEXT NOT NULL,
      reward REAL NOT NULL,            -- CKB per approved submission
      places INTEGER NOT NULL,
      minutes INTEGER NOT NULL,
      questions TEXT,                  -- JSON (survey)
      external_url TEXT,               -- external survey link
      completion_code TEXT,            -- shown at the end of the external survey
      brief TEXT,                      -- job instructions
      deliverable TEXT,                -- job proof: text | link | image
      criteria TEXT,                   -- what makes a submission acceptable
      review_mode TEXT NOT NULL DEFAULT 'auto', -- auto | manual
      status TEXT NOT NULL DEFAULT 'live',      -- draft | live | closed
      funded INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS submissions (
      id TEXT PRIMARY KEY,
      study_id TEXT NOT NULL,
      worker TEXT NOT NULL,
      status TEXT NOT NULL,            -- started | approved | review | rejected
      answers TEXT,                    -- JSON
      code TEXT,
      proof TEXT,
      checks TEXT,                     -- JSON array of check results
      reason TEXT,
      started_at INTEGER NOT NULL,
      submitted_at INTEGER,
      UNIQUE (study_id, worker)
    );
    CREATE TABLE IF NOT EXISTS payouts (
      id TEXT PRIMARY KEY,
      submission_id TEXT NOT NULL UNIQUE,
      worker TEXT NOT NULL,
      study_id TEXT NOT NULL,
      amount REAL NOT NULL,
      status TEXT NOT NULL,            -- queued | sent | succeeded | failed
      payment_hash TEXT,
      seconds REAL,
      simulated INTEGER NOT NULL DEFAULT 1,
      created_at INTEGER NOT NULL
    );
    -- each worker's browser Fiber node, and how far its payout channel has got
    CREATE TABLE IF NOT EXISTS wallets (
      uid TEXT PRIMARY KEY,
      pubkey TEXT NOT NULL UNIQUE,
      address TEXT NOT NULL,
      stage TEXT NOT NULL DEFAULT 'new',  -- new | funding | opening | ready
      starter_at INTEGER,                 -- last time the treasury sent starter CKB
      starter_tx TEXT,
      opened_at INTEGER,                  -- last time the hub asked to open a channel
      updated_at INTEGER NOT NULL
    );
  `);
  // columns added after the first release
  const add = (table: string, col: string) => {
    try {
      d.exec(`ALTER TABLE ${table} ADD COLUMN ${col}`);
    } catch {
      // already there
    }
  };
  for (const col of ["attempts INTEGER NOT NULL DEFAULT 0", "error TEXT", "paid_at INTEGER"]) add("payouts", col);
  // the researcher's on-chain payment that funded the project
  for (const col of ["fund_tx TEXT", "fund_ckb REAL", "fund_from TEXT", "funded_at INTEGER"]) add("studies", col);
  d.exec("CREATE UNIQUE INDEX IF NOT EXISTS studies_fund_tx ON studies (fund_tx)");
  g.__gigearnDb = d;
  seedIfEmpty(d);
  return d;
}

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
