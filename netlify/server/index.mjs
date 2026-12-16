// Netlify Server entry for GigEarn: the app and its Fiber hub behind one public address.
//
// Netlify gives us one Node process with a read-only file system (only /tmp is writable). At start
// this file copies the standalone Next.js build to /tmp, writes the hub's keys from env vars, and
// starts two children: the Fiber node (fnn) and the Next.js server. It exports an HTTP server at
// once (Netlify needs one within 10 s) that passes pages and API calls to Next.js and pipes
// WebSocket upgrades to fnn: that's how a worker's browser wallet reaches the hub, over wss://.
// /tmp is wiped whenever the instance stops, like the container disk on the previous host.
import { createServer, request } from "node:http";
import net from "node:net";
import { spawn } from "node:child_process";
import { chmod, copyFile, cp, mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

const BUNDLE = join(import.meta.dirname, "..", "app");
const ROOT = process.env.GIGEARN_RUN_DIR ?? "/tmp/gigearn";
const APP = join(ROOT, "app");
const HUB = join(ROOT, "hub");
const APP_PORT = Number(process.env.GIGEARN_APP_PORT ?? 3000);
const RPC_PORT = Number(process.env.GIGEARN_HUB_RPC_PORT ?? 8227);
const P2P_PORT = Number(process.env.GIGEARN_HUB_P2P_PORT ?? 8228);
const ARCH = { x64: "x86_64", arm64: "aarch64" }[process.arch] ?? process.arch;

function keep(name, cmd, args, opts) {
  const child = spawn(cmd, args, { stdio: "inherit", ...opts });
  child.on("exit", (code, sig) => {
    console.log(`${name} exited (${code ?? sig}); restarting in 3s`);
    setTimeout(() => keep(name, cmd, args, opts), 3000);
  });
}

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
  const fnn = join(ROOT, "fnn");
  await copyFile(join(BUNDLE, "bin", `fnn-${process.platform}-${ARCH}`), fnn);
  await chmod(fnn, 0o755);
  keep("fnn", fnn, ["-c", join(HUB, "config.yml"), "-d", HUB], {
    env: { ...process.env, RUST_LOG: process.env.RUST_LOG ?? "info" },
  });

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
const booted = boot().catch((e) => {
  console.error("GigEarn failed to start:", e);
  throw e;
});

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
