/**
 * generate-icons.js — Creates PNG icons for the Wristby Sniper extension.
 * Run once with: node generate-icons.js
 * Generates: icons/icon16.png, icons/icon48.png, icons/icon128.png
 */

const fs   = require("fs");
const path = require("path");
const zlib = require("zlib");

const BG_COLOR = [26, 26, 26];
const FG_COLOR = [201, 169, 110];

function crc32(buf) {
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc & 1) ? (0xEDB88320 ^ (crc >>> 1)) : (crc >>> 1);
    }
  }
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

function writeUInt32BE(val) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(val, 0);
  return b;
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, "ascii");
  const lenBuf  = writeUInt32BE(data.length);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf  = writeUInt32BE(crc32(crcInput));
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function mix(a, b, t) {
  return Math.round(a + (b - a) * t);
}

function drawPixel(data, size, x, y, color) {
  if (x < 0 || y < 0 || x >= size || y >= size) return;
  const idx = y * size * 3 + x * 3;
  data[idx] = color[0];
  data[idx + 1] = color[1];
  data[idx + 2] = color[2];
}

function fillRect(data, size, x, y, w, h, color) {
  for (let yy = y; yy < y + h; yy++) {
    for (let xx = x; xx < x + w; xx++) {
      drawPixel(data, size, xx, yy, color);
    }
  }
}

function fillCircle(data, size, cx, cy, r, color) {
  const r2 = r * r;
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
    for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy <= r2) drawPixel(data, size, x, y, color);
    }
  }
}

function makePng(size) {
  const signature = Buffer.from([137,80,78,71,13,10,26,10]);
  const ihdrData = Buffer.alloc(13);
  ihdrData.writeUInt32BE(size, 0);
  ihdrData.writeUInt32BE(size, 4);
  ihdrData[8] = 8;
  ihdrData[9] = 2;
  ihdrData[10] = 0;
  ihdrData[11] = 0;
  ihdrData[12] = 0;
  const ihdr = makeChunk("IHDR", ihdrData);

  const pixels = Buffer.alloc(size * size * 3, 0);
  for (let i = 0; i < pixels.length; i += 3) {
    pixels[i] = BG_COLOR[0];
    pixels[i + 1] = BG_COLOR[1];
    pixels[i + 2] = BG_COLOR[2];
  }

  const watchColor = [230, 192, 120];
  const strap = [120, 94, 54];
  const faceInner = [26, 26, 26];
  const highlight = [245, 225, 170];

  const center = size / 2;
  const faceR = size * 0.28;
  const bodyW = Math.max(2, Math.round(size * 0.14));
  const bodyH = Math.max(4, Math.round(size * 0.28));
  const x = Math.round(center - bodyW / 2);
  const yTop = Math.round(center - faceR - bodyH);
  const yBottom = Math.round(center + faceR);

  fillRect(pixels, size, x, 1, bodyW, yTop - 1, strap);
  fillRect(pixels, size, x, yBottom, bodyW, size - yBottom - 1, strap);
  fillCircle(pixels, size, center, center, faceR + 1, watchColor);
  fillCircle(pixels, size, center, center, faceR - 1, faceInner);
  fillCircle(pixels, size, center, center, Math.max(1, Math.round(faceR * 0.18)), watchColor);

  const handLen = faceR * 0.72;
  for (let i = 0; i < Math.round(handLen); i++) {
    drawPixel(pixels, size, Math.round(center), Math.round(center - i), highlight);
    if (i < handLen * 0.7) drawPixel(pixels, size, Math.round(center + 1), Math.round(center - i), highlight);
  }
  for (let i = 0; i < Math.round(handLen * 0.55); i++) {
    drawPixel(pixels, size, Math.round(center + i), Math.round(center), highlight);
  }

  const rawRows = [];
  for (let y = 0; y < size; y++) {
    const row = Buffer.alloc(1 + size * 3);
    row[0] = 0;
    pixels.copy(row, 1, y * size * 3, y * size * 3 + size * 3);
    rawRows.push(row);
  }

  const rawData = Buffer.concat(rawRows);
  const compressed = zlib.deflateSync(rawData, { level: 9 });
  const idat = makeChunk("IDAT", compressed);
  const iend = makeChunk("IEND", Buffer.alloc(0));
  return Buffer.concat([signature, ihdr, idat, iend]);
}

const dir = path.join(__dirname, "icons");
if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

for (const size of [16, 48, 128]) {
  const png = makePng(size);
  const outPath = path.join(dir, `icon${size}.png`);
  fs.writeFileSync(outPath, png);
  console.log(`Created ${outPath} (${png.length} bytes)`);
}

console.log("Done! Icons written to icons/");