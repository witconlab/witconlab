// Minimal in-memory Google Apps Script runtime for testing strawberry-order/apps-script/*.gs under Node.
// Spreadsheet: Code.gs opens the book via Script Property SHEET_ID (openById) or, if unset, getActiveSpreadsheet();
// both return the same in-memory book, so tests need not set SHEET_ID.
import vm from 'node:vm';
import fs from 'node:fs';
import crypto from 'node:crypto';

const toSigned = (b) => (b > 127 ? b - 256 : b);
const toUnsigned = (b) => (b + 256) % 256;

function createBook() {
  const sheets = new Map();
  function makeSheet(name) {
    const data = [];
    const sh = {
      _name: name, data, formats: {},
      getMaxRows: () => 1000,
      getName() { return name; },
      appendRow(row) { data.push(row.slice()); return sh; },
      getLastRow() { return data.length; },
      getDataRange() { return { getValues: () => data.map((r) => r.slice()) }; },
      getRange(r, c, nr = 1, nc = 1) {
        const cell = (i, j) => (data[r - 1 + i] || [])[c - 1 + j] ?? '';
        return {
          getValue: () => cell(0, 0),
          getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => cell(i, j))),
          setNumberFormat(f) { for (let j = 0; j < nc; j++) sh.formats[c + j] = f; (sh.fmtLog ||= []).push({ r, c, nr, nc, f }); return this; },
          setValue(v) { return this.setValues([[v]]); },
          setValues(vs) {
            vs.forEach((row, i) => row.forEach((v, j) => {
              while (data.length <= r - 1 + i) data.push([]);
              data[r - 1 + i][c - 1 + j] = v;
            }));
            return this;
          },
        };
      },
    };
    return sh;
  }
  const book = {
    sheets,
    getSheetByName: (n) => sheets.get(n) || null,
    insertSheet(n) { const s = makeSheet(n); sheets.set(n, s); return s; },
    rows: (n) => sheets.get(n).data,
  };
  return book;
}

export function loadGas(files) {
  const book = createBook();
  const fetches = { requests: [], responses: [], default: { code: 200, body: '{}' } };
  const props = new Map();
  const cache = new Map();
  const sandbox = { console };
  const ctx = vm.createContext(sandbox);
  ctx.__now = Date.now();

  ctx.SpreadsheetApp = { getActiveSpreadsheet: () => book, openById: () => book };
  // UrlFetchApp mock: records every request; responses are queued via fetches.responses.push({code, body}) or fetches.default.
  ctx.UrlFetchApp = {
    fetch(url, opts) {
      fetches.requests.push({ url, opts });
      const r = fetches.responses.length ? fetches.responses.shift() : fetches.default;
      return { getResponseCode: () => r.code, getContentText: () => r.body };
    },
  };
  ctx.PropertiesService = {
    getScriptProperties: () => ({
      getProperty: (k) => (props.has(k) ? props.get(k) : null),
      setProperty(k, v) { props.set(k, String(v)); return this; },
      deleteProperty(k) { props.delete(k); return this; },
      getKeys: () => [...props.keys()],
    }),
  };
  ctx.CacheService = {
    getScriptCache: () => ({
      get(k) {
        const e = cache.get(k);
        if (!e) return null;
        if (e.exp <= ctx.__now) { cache.delete(k); return null; }
        return e.v;
      },
      put(k, v, ttl) { cache.set(k, { v: String(v), exp: ctx.__now + (ttl || 600) * 1000 }); },
      remove(k) { cache.delete(k); },
    }),
  };
  // locks: how many times a script lock was taken. onLock: test hook run when a lock is acquired
  // (simulates another execution that finished while this one waited for the lock).
  const lockState = { locks: 0, onLock: null };
  const acquire = () => { lockState.locks++; const h = lockState.onLock; lockState.onLock = null; if (h) h(); };
  ctx.LockService = {
    getScriptLock: () => ({ waitLock() { acquire(); }, releaseLock() {}, tryLock: () => { acquire(); return true; } }),
  };
  // DriveApp mock: one folder tree in memory. drive.files: id -> {bytes, sharing, trashed}
  const drive = { folders: new Map(), files: new Map(), n: 0 };
  ctx.DriveApp = {
    Access: { ANYONE_WITH_LINK: 'ANYONE_WITH_LINK' }, Permission: { VIEW: 'VIEW' },
    createFolder(name) {
      const id = 'fold' + ++drive.n;
      const f = { getId: () => id, name, createFile(blob) {
        const fid = 'file' + ++drive.n, rec = { bytes: blob.bytes, type: blob.type, name: blob.name, sharing: null, trashed: false };
        drive.files.set(fid, rec);
        return { getId: () => fid, setSharing(a, p) { rec.sharing = a + ':' + p; return this; } };
      } };
      drive.folders.set(id, f); return f;
    },
    getFolderById(id) { if (!drive.folders.has(id)) throw new Error('no folder'); return drive.folders.get(id); },
    getFileById(id) { const r = drive.files.get(id); if (!r) throw new Error('no file'); return { setTrashed(t) { r.trashed = t; return this; } }; },
  };
  ctx.Logger = { log() {} };
  ctx.Utilities = {
    DigestAlgorithm: { SHA_256: 'SHA_256' },
    computeDigest(alg, input) {
      const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : Buffer.from(input.map(toUnsigned));
      return Array.from(crypto.createHash('sha256').update(buf).digest(), toSigned);
    },
    base64Encode(x) {
      const buf = typeof x === 'string' ? Buffer.from(x, 'utf8') : Buffer.from(x.map(toUnsigned));
      return buf.toString('base64');
    },
    base64Decode: (s) => Array.from(Buffer.from(s, 'base64'), toSigned),
    computeHmacSha256Signature: (v, k) => Array.from(crypto.createHmac('sha256', k).update(v).digest(), toSigned),
    computeRsaSha256Signature: (v, k) => Array.from(crypto.createSign('RSA-SHA256').update(v).sign(k), toSigned),
    base64EncodeWebSafe(x) {
      const buf = typeof x === 'string' ? Buffer.from(x, 'utf8') : Buffer.from(x.map(toUnsigned));
      return buf.toString('base64url') + (buf.length % 3 ? '='.repeat(3 - (buf.length % 3)) : '');
    },
    getUuid: () => crypto.randomUUID(),
    newBlob: (bytes, type, name) => ({ bytes, type, name }),
    // Only the zone-aware 'HH:mm' / 'yyyy-MM-dd' patterns the code uses.
    formatDate(d, tz, pat) {
      const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(d).map((x) => [x.type, x.value]));
      return pat.replace('yyyy', p.year).replace('MM', p.month).replace('dd', p.day).replace('HH', p.hour).replace('mm', p.minute);
    },
  };
  const triggers = [];
  ctx.ScriptApp = {
    getProjectTriggers: () => triggers.slice(),
    deleteTrigger(t) { triggers.splice(triggers.indexOf(t), 1); },
    newTrigger(fn) {
      const t = { fn, getHandlerFunction: () => fn };
      return { timeBased() { return { everyHours(n) { t.hours = n; return { create() { triggers.push(t); return t; } }; } }; } };
    },
  };
  ctx.ContentService = {
    MimeType: { JSON: 'JSON', TEXT: 'TEXT' },
    createTextOutput(text) {
      return { _text: text, setMimeType() { return this; }, getContent() { return this._text; } };
    },
  };

  // Make Date.now / new Date() follow ctx.__now.
  vm.runInContext(`
    (function () {
      var RealDate = Date;
      Date = class extends RealDate {
        constructor(...a) { if (a.length) super(...a); else super(__now); }
        static now() { return __now; }
      };
    })();
  `, ctx);

  for (const f of files) vm.runInContext(fs.readFileSync(f, 'utf8'), ctx, { filename: f });

  function call(action, body = {}) {
    const out = ctx.doPost({ postData: { contents: JSON.stringify({ action, ...body }) } });
    return JSON.parse(out.getContent());
  }
  return { ctx, call, book, fetches, props, cache, lockState, triggers, drive };
}

const dir = new URL('../apps-script/', import.meta.url).pathname;
// Loads Logic, Code, Admin (if present), Notify in that order.
export function loadStrawberry() {
  const files = ['Logic.gs', 'Code.gs', 'Admin.gs', 'Notify.gs'].map((f) => dir + f).filter((f) => fs.existsSync(f));
  return loadGas(files);
}
