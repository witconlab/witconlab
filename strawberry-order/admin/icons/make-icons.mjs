// Regenerates icon-192.png / icon-512.png (built-ins only): node strawberry-order/admin/icons/make-icons.mjs
import zlib from 'node:zlib';
import fs from 'node:fs';
const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b) => { let c = ~0; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };
const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
function png(n) {
  const raw = Buffer.alloc(n * (n * 4 + 1));
  for (let y = 0; y < n; y++) {
    raw[y * (n * 4 + 1)] = 0;
    for (let x = 0; x < n; x++) {
      const u = x / n - 0.5, v = y / n - 0.5; // -0.5..0.5
      let c = [214, 49, 74]; // background red (maskable-safe full bleed)
      const bx = u, by = v - 0.06;
      const w = 0.30 * (1 - Math.max(0, by + 0.05) * 0.9); // berry narrows toward bottom
      const inBerry = by > -0.22 && by < 0.34 && Math.abs(bx) < w * Math.sqrt(Math.max(0, 1 - (by / 0.36) ** 2)) + 0.02 * (by < 0 ? 1 : 0) && (bx / 0.32) ** 2 + ((by - 0.02) / 0.34) ** 2 < 1.15;
      if (inBerry) {
        c = [255, 248, 243];
        const gx = ((x / n) * 9) % 1, gy = ((y / n) * 9) % 1;
        if (Math.hypot(gx - 0.5, gy - 0.5) < 0.1 && by > -0.1) c = [214, 49, 74];
      }
      if (by < -0.14 && by > -0.26 && Math.abs(bx) < 0.2 - (-0.14 - by) * -0.4 && inBerry === false && Math.abs(bx) < 0.18) c = [63, 138, 75];
      if (Math.abs(bx) < 0.025 && by < -0.2 && by > -0.32) c = [63, 138, 75];
      const o = y * (n * 4 + 1) + 1 + x * 4;
      raw[o] = c[0]; raw[o + 1] = c[1]; raw[o + 2] = c[2]; raw[o + 3] = 255;
    }
  }
  const ih = Buffer.alloc(13); ih.writeUInt32BE(n, 0); ih.writeUInt32BE(n, 4); ih[8] = 8; ih[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
const dir = new URL('.', import.meta.url).pathname;
for (const n of [192, 512]) fs.writeFileSync(`${dir}icon-${n}.png`, png(n));
