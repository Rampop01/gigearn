// Production entry point for hosting GigEarn and its Fiber hub behind one public port.
//
// The hosting platform gives us a single HTTPS port. Pages and API calls go to Next.js as usual.
// WebSocket upgrades go to the Fiber node (fnn) on localhost: that's how a worker's browser
// wallet connects to the hub, over wss:// on the same domain as the app.
import { createServer } from "node:http";
import net from "node:net";
import next from "next";

const port = Number(process.env.PORT || 3000);
const hubWs = { host: "127.0.0.1", port: Number(process.env.HUB_WS_PORT || 8228) };

const app = next({ dev: false });
const handle = app.getRequestHandler();
await app.prepare();

const server = createServer((req, res) => handle(req, res));

server.on("upgrade", (req, socket, head) => {
  const upstream = net.connect(hubWs, () => {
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

// Next.js adds its own "upgrade" listener to this server on the first request it handles (it's
// for dev-mode live reload). It would close the wallets' sockets, so every upgrade stays ours.
const on = server.on.bind(server);
server.on = server.addListener = (event, fn) => (event === "upgrade" ? server : on(event, fn));

server.listen(port, () => console.log(`GigEarn on :${port}, hub WebSocket -> ${hubWs.host}:${hubWs.port}`));
