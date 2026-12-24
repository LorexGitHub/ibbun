import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize, sep } from "node:path";
const [folder = "ideas", port = "5290"] = process.argv.slice(2);
const root = join(import.meta.dirname, folder) + sep;
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".jpg": "image/jpeg" };
createServer(async (req, res) => {
  const path = new URL(req.url, "http://x").pathname, file = normalize(join(root, path === "/" ? "index.html" : path));
  if (!file.startsWith(root)) return res.writeHead(404).end();
  try { const body = await readFile(file); res.writeHead(200, { "content-type": `${types[extname(file)] ?? "text/plain"}; charset=utf-8`, "cache-control": "no-store" }).end(body); } catch { res.writeHead(404).end(); }
}).listen(Number(port), "127.0.0.1", () => console.log(`${folder}: http://127.0.0.1:${port}`));
