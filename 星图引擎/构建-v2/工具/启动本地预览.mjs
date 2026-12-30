import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..', '..');
const port = Number(process.argv[2] ?? 8765);
const mime = new Map([
  ['.html','text/html; charset=utf-8'],['.js','text/javascript; charset=utf-8'],['.css','text/css; charset=utf-8'],
  ['.json','application/json; charset=utf-8'],['.glb','model/gltf-binary'],['.gz','application/gzip'],['.png','image/png'],
]);
http.createServer((request, response) => {
  let decoded;
  try { decoded = decodeURIComponent(new URL(request.url, 'http://localhost').pathname); }
  catch { response.writeHead(400).end('Bad URL'); return; }
  const target = path.resolve(root, `.${decoded}`);
  if (target !== root && !target.startsWith(`${root}${path.sep}`)) { response.writeHead(403).end('Forbidden'); return; }
  fs.stat(target, (statError, stat) => {
    if (statError || !stat.isFile()) { response.writeHead(404).end('Not found'); return; }
    response.writeHead(200, { 'Content-Type': mime.get(path.extname(target).toLowerCase()) ?? 'application/octet-stream', 'Content-Length': stat.size, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    fs.createReadStream(target).pipe(response);
  });
}).listen(port, '127.0.0.1', () => process.stdout.write(`Preview server: http://127.0.0.1:${port}/星图引擎/构建-v2/场景试点/everus-harbor/preview.html\n`));
