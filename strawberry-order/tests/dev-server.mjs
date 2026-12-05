// Local dev server (not a test): serves strawberry-order/ and runs the real Apps Script backend in memory at POST /api.
// Run: node strawberry-order/tests/dev-server.mjs   (PORT env, default 8787)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { loadStrawberry } from './gas-harness.mjs';

const root = path.resolve(new URL('..', import.meta.url).pathname);
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.webmanifest': 'application/manifest+json', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png' };

// 시나리오 시험용: 고정 시계(/__time), 문자·푸시 기록(/__outbox), /__hourly, /__reset. 개발 서버 전용.
const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const FAKE_SA = JSON.stringify({ client_email: 'dev@example.iam.gserviceaccount.com', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) });
let fixedNow = null, outbox = [], g;
const nowMs = () => (fixedNow ?? Date.now());
const upsert = (sheet, k, v) => {
  const rows = g.book.rows(sheet);
  const r = rows.find((x) => x[0] === k);
  if (r) r[1] = v; else rows.push([k, v]);
};
function boot() {
  g = loadStrawberry();
  g.ctx.__now = nowMs();
  g.ctx.setup();
  const prices = { P15: 30000, P29: 22000, DL: 20000, DM: 16000, DS: 12000 };
  const stock = { P15: 8, P29: 8, DL: 5, DM: 5, DS: 5 };
  for (const k in prices) { upsert('설정', 'price_' + k, prices[k]); upsert('재고', k, stock[k]); }
  upsert('설정', 'bank', '농협'); upsert('설정', 'account', '351-0000-0000-00'); upsert('설정', 'holder', '홍길동');
  g.props.set('ADMIN_PIN', '123456');
  g.ctx.photoUrl_ = (id) => '/__photo/' + id; // 드라이브 대신 메모리 사진
  g.props.set('SOLAPI_KEY', 'dummy'); g.props.set('SOLAPI_SECRET', 'dummy'); g.props.set('SOLAPI_FROM', '01000000000');
  g.props.set('FCM_PROJECT_ID', 'dummy-project'); g.props.set('FCM_SA_JSON', FAKE_SA); g.props.set('FCM_TOKENS', '["dummy-token"]');
  g.ctx.UrlFetchApp.fetch = (url, opts) => {
    const body = typeof opts?.payload === 'string' ? JSON.parse(opts.payload) : null;
    let text = '{}';
    if (url.includes('api.solapi.com')) outbox.push({ to: body.message.to, text: body.message.text });
    else if (url.includes('fcm.googleapis.com')) outbox.push({ title: body.message.notification.title, body: body.message.notification.body });
    else if (url.includes('oauth2.googleapis.com')) text = '{"access_token":"dummy-at"}';
    return { getResponseCode: () => 200, getContentText: () => text };
  };
}
boot();

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname.startsWith('/__')) {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      const json = (o) => { res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(o)); };
      const p = url.pathname;
      if (p === '/__outbox' && req.method === 'GET') return json(outbox);
      if (p === '/__outbox/clear') { outbox = []; return json({ ok: true }); }
      if (p === '/__time') { const iso = JSON.parse(body || '{}').iso; fixedNow = iso ? Date.parse(iso) : null; g.ctx.__now = nowMs(); return json({ ok: true, now: new Date(g.ctx.__now).toISOString() }); }
      if (p === '/__hourly') { g.ctx.__now = nowMs(); g.ctx.hourlyJob(); return json({ ok: true }); }
      const ph = p.startsWith('/__photo/') && g.drive.files.get(p.slice(9));
      if (ph) { res.writeHead(200, { 'Content-Type': 'image/jpeg' }); return res.end(Buffer.from(ph.bytes.map((b) => (b + 256) % 256))); }
      if (p === '/__reset') { outbox = []; boot(); return json({ ok: true }); }
      res.writeHead(404); res.end('not found');
    });
    return;
  }
  if (req.method === 'POST' && url.pathname === '/api') {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      g.ctx.__now = nowMs();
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
