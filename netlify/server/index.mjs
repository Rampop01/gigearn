// Netlify Server entry for GigEarn: the app and its Fiber hub behind one public address.
//
// Netlify gives us one Node process with a read-only file system (only /tmp is writable, and it
// is wiped when the instance stops). On start this file copies the standalone Next.js build to
// /tmp, writes the hub's keys from env vars, restores the hub's channel store from Postgres, and
// starts two children: the Fiber node (fnn) and the Next.js server. On shutdown it stops fnn and
// saves the store back, so the hub keeps its channels across restarts.
//
// The exported HTTP server passes pages and API calls to Next.js and pipes WebSocket upgrades to
// fnn: that's how a worker's browser wallet reaches the hub, over wss://.
import { createServer, request } from "node:http";
import net from "node:net";
import { spawn } from "node:child_process";
import { gunzipSync, gzipSync } from "node:zlib";
import { chmod, copyFile, cp, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join, relative } from "node:path";
import { onShutdown, onStart } from "@netlify/server";
import postgres from "postgres";

const BUNDLE = join(import.meta.dirname, "..", "app");
const ROOT = process.env.GIGEARN_RUN_DIR ?? "/tmp/gigearn";
const APP = join(ROOT, "app");
const HUB = join(ROOT, "hub");
const STORE = join(HUB, "fiber", "store");
const APP_PORT = Number(process.env.GIGEARN_APP_PORT ?? 3000);
const RPC_PORT = Number(process.env.GIGEARN_HUB_RPC_PORT ?? 8227);
const P2P_PORT = Number(process.env.GIGEARN_HUB_P2P_PORT ?? 8228);
const ARCH = { x64: "x86_64", arm64: "aarch64" }[process.arch] ?? process.arch;
const SNAPSHOT_ID = process.env.GIGEARN_SNAPSHOT_ID ?? process.env.HUB_PEER_ID ?? "hub";

const sql = process.env.DATABASE_URL ? postgres(process.env.DATABASE_URL, { max: 1, prepare: false, onnotice: () => {} }) : null;

// ---- children ----------------------------------------------------------------------------------

const children = new Map();
let stopping = false;

function keep(name, cmd, args, opts) {
  const child = spawn(cmd, args, { stdio: "inherit", ...opts });
  children.set(name, child);
  child.on("exit", (code, sig) => {
    if (stopping) return;
    console.log(`${name} exited (${code ?? sig}); restarting in 3s`);
    setTimeout(() => !stopping && keep(name, cmd, args, opts), 3000);
  });
}

/** Ask a child to stop and wait for it, killing it if it takes too long. */
function stop(name, ms) {
  const child = children.get(name);
  if (!child || child.exitCode !== null || child.signalCode !== null) return Promise.resolve();
  return new Promise((resolve) => {
    const kill = setTimeout(() => child.kill("SIGKILL"), ms);
    child.once("exit", () => (clearTimeout(kill), resolve()));
    child.kill("SIGTERM");
  });
}

// ---- hub store snapshot -----------------------------------------------------------------------
// A snapshot is taken only after fnn has stopped, so it is consistent. It is deleted as soon as it
// is restored: if the instance later dies without a clean shutdown, the next start begins with an
// empty store (the hub forgets its channels) instead of an out-of-date copy of them.

async function files(dir) {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true }).catch(() => [])) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...(await files(p)));
    else if (!/^LOG/.test(e.name)) out.push(p);
  }
  return out;
}

async function saveSnapshot() {
  if (!sql) return;
  const list = await files(STORE);
  if (!list.length) return;
  const entries = await Promise.all(list.map(async (p) => [relative(STORE, p), (await readFile(p)).toString("base64")]));
  const data = gzipSync(JSON.stringify(entries));
  await sql`INSERT INTO hub_snapshots (id, data, taken_at) VALUES (${SNAPSHOT_ID}, ${data}, ${Date.now()})
            ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, taken_at = EXCLUDED.taken_at`;
  console.log(`hub store saved: ${entries.length} files, ${data.length} bytes`);
}

async function restoreSnapshot() {
  if (!sql) return;
  await sql`CREATE TABLE IF NOT EXISTS hub_snapshots (id TEXT PRIMARY KEY, data BYTEA NOT NULL, taken_at BIGINT NOT NULL)`;
  const [row] = await sql`DELETE FROM hub_snapshots WHERE id = ${SNAPSHOT_ID} RETURNING data, taken_at`;
  if (!row) return console.log("no saved hub store: starting fresh");
  const entries = JSON.parse(gunzipSync(row.data).toString());
  await rm(STORE, { recursive: true, force: true });
  for (const [rel, b64] of entries) {
    const p = join(STORE, rel);
    await mkdir(dirname(p), { recursive: true });
    await writeFile(p, Buffer.from(b64, "base64"));
  }
  console.log(`hub store restored: ${entries.length} files from ${new Date(Number(row.taken_at)).toISOString()}`);
}

// ---- start and stop ---------------------------------------------------------------------------

async function boot() {
  for (const v of ["HUB_CKB_KEY", "HUB_NODE_SK", "FIBER_SECRET_KEY_PASSWORD"]) {
    if (!process.env[v]) throw new Error(`${v} is not set`);
  }
  await mkdir(join(HUB, "ckb"), { recursive: true, mode: 0o700 });
  await mkdir(join(HUB, "fiber"), { recursive: true, mode: 0o700 });
  await writeFile(join(HUB, "ckb", "key"), process.env.HUB_CKB_KEY.replace(/^0x/, ""), { mode: 0o600 });
  await writeFile(join(HUB, "fiber", "sk"), Buffer.from(process.env.HUB_NODE_SK, "base64"), { mode: 0o600 });
  const config = (await readFile(join(BUNDLE, "hub-config.yml"), "utf8"))
    .replace('"/ip4/127.0.0.1/tcp/8228"', `"/ip4/127.0.0.1/tcp/${P2P_PORT}"`)
    .replace('"127.0.0.1:8227"', `"127.0.0.1:${RPC_PORT}"`);
  await writeFile(join(HUB, "config.yml"), config);
  await restoreSnapshot().catch((e) => console.error("hub store restore failed, starting fresh:", e.message));
  const fnn = join(ROOT, "fnn");
  await copyFile(join(BUNDLE, "bin", `fnn-${process.platform}-${ARCH}`), fnn);
  await chmod(fnn, 0o755);
  keep("fnn", fnn, ["-c", join(HUB, "config.yml"), "-d", HUB], {
    env: { ...process.env, RUST_LOG: process.env.RUST_LOG ?? "info" },
  });

  // Start from a clean copy: Next keeps rendered pages under .next/server/route-cache at run time,
  // and an old copy left in /tmp would serve pages from an earlier build.
  await rm(APP, { recursive: true, force: true });
  await cp(join(BUNDLE, "next"), APP, { recursive: true });
  keep("next", process.execPath, ["server.js"], {
    cwd: APP,
    env: {
      ...process.env,
      NODE_ENV: "production",
      PORT: String(APP_PORT),
      HOSTNAME: "127.0.0.1",
      HUB_RPC_URL: `http://127.0.0.1:${RPC_PORT}`,
    },
  });
}

let booted;
onStart(async () => {
  booted = boot();
  await booted;
  await ready();
});

onShutdown(async ({ drained }) => {
  stopping = true;
  // wallets' sockets close when fnn stops; pages in flight get a moment to finish first
  await Promise.race([drained, new Promise((r) => setTimeout(r, 10_000))]);
  await stop("fnn", 30_000);
  await saveSnapshot().catch((e) => console.error("hub store save failed:", e.message));
  await stop("next", 5_000);
  await sql?.end({ timeout: 5 });
});

// ---- traffic ----------------------------------------------------------------------------------

const listening = (port) =>
  new Promise((ok) => {
    const s = net.connect(port, "127.0.0.1", () => (s.destroy(), ok(true)));
    s.on("error", () => ok(false));
  });

/** Wait (up to ~15 s, inside Netlify's 20 s budget) for Next.js to accept connections. */
async function ready() {
  try {
    await booted;
  } catch {
    return false;
  }
  for (let i = 0; i < 60; i++) {
    if (await listening(APP_PORT)) return true;
    await new Promise((r) => setTimeout(r, 250));
  }
  return false;
}

const server = createServer(async (req, res) => {
  if (!(await ready())) {
    res.writeHead(503, { "content-type": "text/html; charset=utf-8", "retry-after": "5" });
    return res.end('<!doctype html><meta http-equiv="refresh" content="5"><p style="font-family:sans-serif">GigEarn is starting, this page reloads in a few seconds.</p>');
  }
  const upstream = request(
    { host: "127.0.0.1", port: APP_PORT, method: req.method, path: req.url, headers: req.headers },
    (up) => {
      res.writeHead(up.statusCode ?? 502, up.rawHeaders);
      up.pipe(res);
    },
  );
  upstream.on("error", (e) => {
    if (!res.headersSent) res.writeHead(502, { "content-type": "text/plain" });
    res.end(`upstream error: ${e.message}`);
  });
  req.pipe(upstream);
});

server.on("upgrade", (req, socket, head) => {
  const upstream = net.connect({ host: "127.0.0.1", port: P2P_PORT }, () => {
    // replay the upgrade request to fnn as it arrived, then join the two sockets
    let raw = `${req.method} ${req.url} HTTP/1.1\r\n`;
    for (let i = 0; i < req.rawHeaders.length; i += 2) raw += `${req.rawHeaders[i]}: ${req.rawHeaders[i + 1]}\r\n`;
    upstream.write(raw + "\r\n");
    if (head?.length) upstream.write(head);
    socket.pipe(upstream).pipe(socket);
  });
  const close = () => {
    socket.destroy();
    upstream.destroy();
  };
  upstream.on("error", close);
  socket.on("error", close);
  upstream.setTimeout(0);
  socket.setTimeout(0);
});

export default server;
