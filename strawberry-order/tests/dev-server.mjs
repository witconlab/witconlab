// Local dev server (not a test): serves strawberry-order/ and runs the real Apps Script backend in memory at POST /api.
// Run: node strawberry-order/tests/dev-server.mjs   (PORT env, default 8787)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { loadStrawberry } from './gas-harness.mjs';

const root = path.resolve(new URL('..', import.meta.url).pathname);
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.webmanifest': 'application/manifest+json', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png' };

const g = loadStrawberry();
g.ctx.__now = Date.now();
g.ctx.setup();
const upsert = (sheet, k, v) => {
  const rows = g.book.rows(sheet);
  const r = rows.find((x) => x[0] === k);
  if (r) r[1] = v; else rows.push([k, v]);
};
const prices = { P15: 30000, P29: 22000, DL: 20000, DM: 16000, DS: 12000 };
const stock = { P15: 8, P29: 8, DL: 5, DM: 5, DS: 5 };
for (const k in prices) { upsert('설정', 'price_' + k, prices[k]); upsert('재고', k, stock[k]); }
upsert('설정', 'bank', '농협'); upsert('설정', 'account', '351-0000-0000-00'); upsert('설정', 'holder', '홍길동');
g.props.set('ADMIN_PIN', '123456');

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (req.method === 'POST' && url.pathname === '/api') {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      g.ctx.__now = Date.now();
      let out;
      try { out = g.ctx.doPost({ postData: { contents: body } }).getContent(); } catch (e) { out = JSON.stringify({ ok: false, error: 'SERVER' }); }
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(out);
    });
    return;
  }
  if (url.pathname === '/js/config.js') {
    res.writeHead(200, { 'Content-Type': MIME['.js'] });
    return res.end("export const API_URL = '/api';\n");
  }
  let p;
  try { p = decodeURIComponent(url.pathname); } catch (e) { res.writeHead(404); return res.end('not found'); }
  if (p.endsWith('/')) p += 'index.html';
  const file = path.join(root, p);
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404); return res.end('not found');
  }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
const port = Number(process.env.PORT) || 8787;
server.listen(port, () => console.log(`strawberry dev server: http://localhost:${port}/`));
