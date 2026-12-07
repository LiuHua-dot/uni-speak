/* Minimal static server for local preview of the built app.
   Run: node tools/serve.js dist 8901 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = process.argv[2] || path.join(here, '..', 'dist');
const port = parseInt(process.argv[3] || '8901', 10);

const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
};

http
  .createServer((req, res) => {
    let p = decodeURIComponent((req.url || '/').split('?')[0]);

    if (p === '/__probe') {
      const q = (req.url.split('?')[1] || '').slice(2);
      fs.appendFileSync(path.join(here, 'probe.log'), decodeURIComponent(q) + '\n');
      res.writeHead(204);
      res.end();
      return;
    }

    if (p === '/') p = '/index.html';
    const file = path.join(root, p);
    fs.readFile(file, (err, data) => {
      if (err) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('404');
        return;
      }
      res.writeHead(200, {
        'Content-Type': types[path.extname(file)] || 'application/octet-stream',
        'Cache-Control': 'no-store',
      });
      res.end(data);
    });
  })
  .listen(port, '127.0.0.1', () => console.log(`http://127.0.0.1:${port}`));
