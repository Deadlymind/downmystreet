// A tiny server for trying the game on this computer: node tools/serve.mjs [port]
import { createReadStream, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = normalize(join(fileURLToPath(import.meta.url), "..", ".."));
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".woff2": "font/woff2", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".txt": "text/plain; charset=utf-8" };
const port = Number(process.env.PORT ?? process.argv[2] ?? 4310);
createServer((ask, answer) => {
  let path = "";
  try {
    path = decodeURIComponent(new URL(ask.url, "http://localhost").pathname);
  } catch {
    answer.writeHead(400).end();
    return;
  }
  const file = normalize(join(root, path.endsWith("/") ? `${path}index.html` : path));
  let size = -1;
  try {
    const found = statSync(file);
    if (found.isFile() && (file + sep).startsWith(root)) size = found.size;
  } catch {}
  if (size < 0) {
    answer.writeHead(404, { "content-type": "text/plain" }).end("Not found");
    return;
  }
  answer.writeHead(200, { "content-type": types[extname(file)] ?? "application/octet-stream", "content-length": size, "cache-control": "no-store" });
  createReadStream(file).pipe(answer);
}).listen(port, "127.0.0.1", () => console.log(`Down My Street: http://localhost:${port}`));
