import { unzlibSync, zlibSync } from 'fflate';

export type RgbaColor = [number, number, number, number];

// Minimal 5x7 uppercase/ASCII bitmap glyphs encoded as 7 5-bit rows per character for PNG poster labels
const GLYPHS_5X7: Record<string, number[]> = {
  A: [0x0e, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x11],
  B: [0x1e, 0x11, 0x11, 0x1e, 0x11, 0x11, 0x1e],
  C: [0x0e, 0x11, 0x10, 0x10, 0x10, 0x11, 0x0e],
  D: [0x1c, 0x12, 0x11, 0x11, 0x11, 0x12, 0x1c],
  E: [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x1f],
  F: [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x10],
  G: [0x0e, 0x11, 0x10, 0x17, 0x11, 0x11, 0x0f],
  H: [0x11, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x11],
  I: [0x0e, 0x04, 0x04, 0x04, 0x04, 0x04, 0x0e],
  J: [0x07, 0x02, 0x02, 0x02, 0x02, 0x12, 0x0c],
  K: [0x11, 0x12, 0x14, 0x18, 0x14, 0x12, 0x11],
  L: [0x10, 0x10, 0x10, 0x10, 0x10, 0x10, 0x1f],
  M: [0x11, 0x1b, 0x15, 0x15, 0x11, 0x11, 0x11],
  N: [0x11, 0x19, 0x15, 0x13, 0x11, 0x11, 0x11],
  O: [0x0e, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e],
  P: [0x1e, 0x11, 0x11, 0x1e, 0x10, 0x10, 0x10],
  Q: [0x0e, 0x11, 0x11, 0x11, 0x15, 0x12, 0x0d],
  R: [0x1e, 0x11, 0x11, 0x1e, 0x14, 0x12, 0x11],
  S: [0x0f, 0x10, 0x10, 0x0e, 0x01, 0x01, 0x1e],
  T: [0x1f, 0x04, 0x04, 0x04, 0x04, 0x04, 0x04],
  U: [0x11, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e],
  V: [0x11, 0x11, 0x11, 0x11, 0x11, 0x0a, 0x04],
  W: [0x11, 0x11, 0x11, 0x15, 0x15, 0x1b, 0x11],
  X: [0x11, 0x11, 0x0a, 0x04, 0x0a, 0x11, 0x11],
  Y: [0x11, 0x11, 0x0a, 0x04, 0x04, 0x04, 0x04],
  Z: [0x1f, 0x01, 0x02, 0x04, 0x08, 0x10, 0x1f],
  '0': [0x0e, 0x11, 0x13, 0x15, 0x19, 0x11, 0x0e],
  '1': [0x04, 0x0c, 0x04, 0x04, 0x04, 0x04, 0x0e],
  '2': [0x0e, 0x11, 0x01, 0x06, 0x08, 0x10, 0x1f],
  '3': [0x1e, 0x01, 0x01, 0x0e, 0x01, 0x01, 0x1e],
  '4': [0x02, 0x06, 0x0a, 0x12, 0x1f, 0x02, 0x02],
  '5': [0x1f, 0x10, 0x1e, 0x01, 0x01, 0x11, 0x0e],
  '6': [0x0e, 0x10, 0x10, 0x1e, 0x11, 0x11, 0x0e],
  '7': [0x1f, 0x01, 0x02, 0x04, 0x08, 0x08, 0x08],
  '8': [0x0e, 0x11, 0x11, 0x0e, 0x11, 0x11, 0x0e],
  '9': [0x0e, 0x11, 0x11, 0x0f, 0x01, 0x01, 0x0e],
  '-': [0x00, 0x00, 0x00, 0x1f, 0x00, 0x00, 0x00],
  ':': [0x00, 0x04, 0x04, 0x00, 0x04, 0x04, 0x00],
  '.': [0x00, 0x00, 0x00, 0x00, 0x00, 0x04, 0x04],
  '/': [0x01, 0x02, 0x02, 0x04, 0x08, 0x08, 0x10],
  ' ': [0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00],
};

function readU32BE(buf: Uint8Array, offset: number): number {
  return (
    ((buf[offset] << 24) |
      (buf[offset + 1] << 16) |
      (buf[offset + 2] << 8) |
      buf[offset + 3]) >>>
    0
  );
}

function writeU32BE(buf: Uint8Array, offset: number, val: number): void {
  buf[offset] = (val >>> 24) & 0xff;
  buf[offset + 1] = (val >>> 16) & 0xff;
  buf[offset + 2] = (val >>> 8) & 0xff;
  buf[offset + 3] = val & 0xff;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  writeU32BE(out, 0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  const crc = crc32(out.subarray(4, 8 + data.length));
  writeU32BE(out, 8 + data.length, crc);
  return out;
}

/**
 * Pure TypeScript RGBA -> PNG encoder using fflate deflate. Zero native modules needed.
 */
export function encodeRgbaToPng(
  width: number,
  height: number,
  rgba: Uint8Array,
): Uint8Array {
  const raw = new Uint8Array(height * (1 + width * 4));
  for (let y = 0; y < height; y++) {
    const rowStart = y * (1 + width * 4);
    raw[rowStart] = 0; // filter 0 (None)
    raw.set(rgba.subarray(y * width * 4, (y + 1) * width * 4), rowStart + 1);
  }

  const ihdr = new Uint8Array(13);
  writeU32BE(ihdr, 0, width);
  writeU32BE(ihdr, 4, height);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = zlibSync(raw, { level: 3 });
  const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const c1 = pngChunk('IHDR', ihdr);
  const c2 = pngChunk('IDAT', idat);
  const c3 = pngChunk('IEND', new Uint8Array(0));

  const out = new Uint8Array(sig.length + c1.length + c2.length + c3.length);
  let pos = 0;
  out.set(sig, pos);
  pos += sig.length;
  out.set(c1, pos);
  pos += c1.length;
  out.set(c2, pos);
  pos += c2.length;
  out.set(c3, pos);
  return out;
}

/**
 * Minimal RGBA/RGB PNG decoder using fflate.unzlibSync (used for on-device dominant color extraction).
 */
export function decodePngRgba(
  pngBytes: Uint8Array,
): { width: number; height: number; rgba: Uint8Array } | null {
  if (pngBytes.length < 24) return null;
  if (pngBytes[0] !== 137 || pngBytes[1] !== 80 || pngBytes[2] !== 78 || pngBytes[3] !== 71) {
    return null;
  }

  let width = 0;
  let height = 0;
  let colorType = 6;
  const idatChunks: Uint8Array[] = [];
  let offset = 8;

  while (offset + 12 <= pngBytes.length) {
    const len = readU32BE(pngBytes, offset);
    const type = String.fromCharCode(
      pngBytes[offset + 4],
      pngBytes[offset + 5],
      pngBytes[offset + 6],
      pngBytes[offset + 7],
    );
    const dataStart = offset + 8;
    const dataEnd = dataStart + len;
    if (dataEnd + 4 > pngBytes.length) break;

    const payload = pngBytes.subarray(dataStart, dataEnd);
    if (type === 'IHDR' && payload.length >= 10) {
      width = readU32BE(payload, 0);
      height = readU32BE(payload, 4);
      colorType = payload[9];
    } else if (type === 'IDAT') {
      idatChunks.push(payload);
    } else if (type === 'IEND') {
      break;
    }
    offset = dataEnd + 4;
  }

  if (!width || !height || idatChunks.length === 0) return null;
  const bpp = colorType === 2 ? 3 : colorType === 6 ? 4 : colorType === 0 ? 1 : 2;
  const totalLen = idatChunks.reduce((s, c) => s + c.length, 0);
  const compressed = new Uint8Array(totalLen);
  let p = 0;
  for (const ch of idatChunks) {
    compressed.set(ch, p);
    p += ch.length;
  }

  const raw = unzlibSync(compressed);
  const stride = width * bpp;
  const rgba = new Uint8Array(width * height * 4);
  const prevRow = new Uint8Array(stride);
  const currRow = new Uint8Array(stride);

  const paeth = (a: number, b: number, c: number) => {
    const pVal = a + b - c;
    const pa = Math.abs(pVal - a);
    const pb = Math.abs(pVal - b);
    const pc = Math.abs(pVal - c);
    return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
  };

  for (let y = 0; y < height; y++) {
    const srcOffset = y * (1 + stride);
    if (srcOffset + 1 + stride > raw.length) break;
    const filter = raw[srcOffset];
    for (let x = 0; x < stride; x++) {
      const byteVal = raw[srcOffset + 1 + x];
      const left = x >= bpp ? currRow[x - bpp] : 0;
      const up = prevRow[x];
      const upLeft = x >= bpp ? prevRow[x - bpp] : 0;
      if (filter === 0) currRow[x] = byteVal;
      else if (filter === 1) currRow[x] = (byteVal + left) & 0xff;
      else if (filter === 2) currRow[x] = (byteVal + up) & 0xff;
      else if (filter === 3) currRow[x] = (byteVal + ((left + up) >> 1)) & 0xff;
      else currRow[x] = (byteVal + paeth(left, up, upLeft)) & 0xff;
    }
    prevRow.set(currRow);

    for (let x = 0; x < width; x++) {
      const outIdx = (y * width + x) * 4;
      if (bpp === 4) {
        rgba[outIdx] = currRow[x * 4];
        rgba[outIdx + 1] = currRow[x * 4 + 1];
        rgba[outIdx + 2] = currRow[x * 4 + 2];
        rgba[outIdx + 3] = currRow[x * 4 + 3];
      } else if (bpp === 3) {
        rgba[outIdx] = currRow[x * 3];
        rgba[outIdx + 1] = currRow[x * 3 + 1];
        rgba[outIdx + 2] = currRow[x * 3 + 2];
        rgba[outIdx + 3] = 255;
      } else {
        const lum = currRow[x * bpp];
        rgba[outIdx] = lum;
        rgba[outIdx + 1] = lum;
        rgba[outIdx + 2] = lum;
        rgba[outIdx + 3] = 255;
      }
    }
  }

  return { width, height, rgba };
}

export class PixelCanvas {
  readonly rgba: Uint8Array;
  constructor(
    readonly width: number,
    readonly height: number,
    fill: RgbaColor = [250, 248, 242, 255],
  ) {
    this.rgba = new Uint8Array(width * height * 4);
    this.fillRect(0, 0, width, height, fill);
  }

  fillRect(x: number, y: number, w: number, h: number, color: RgbaColor): void {
    const x0 = Math.max(0, Math.floor(x));
    const y0 = Math.max(0, Math.floor(y));
    const x1 = Math.min(this.width, Math.floor(x + w));
    const y1 = Math.min(this.height, Math.floor(y + h));
    for (let py = y0; py < y1; py++) {
      for (let px = x0; px < x1; px++) {
        const idx = (py * this.width + px) * 4;
        this.rgba[idx] = color[0];
        this.rgba[idx + 1] = color[1];
        this.rgba[idx + 2] = color[2];
        this.rgba[idx + 3] = color[3];
      }
    }
  }

  strokeRect(x: number, y: number, w: number, h: number, thickness: number, color: RgbaColor): void {
    this.fillRect(x, y, w, thickness, color);
    this.fillRect(x, y + h - thickness, w, thickness, color);
    this.fillRect(x, y, thickness, h, color);
    this.fillRect(x + w - thickness, y, thickness, h, color);
  }

  drawText(x: number, y: number, text: string, scale: number, color: RgbaColor): void {
    const upper = text.toUpperCase();
    let cursorX = x;
    for (let i = 0; i < upper.length; i++) {
      const glyph = GLYPHS_5X7[upper[i]] ?? GLYPHS_5X7[' '];
      for (let row = 0; row < 7; row++) {
        const bits = glyph[row];
        for (let col = 0; col < 5; col++) {
          if ((bits >> (4 - col)) & 1) {
            this.fillRect(cursorX + col * scale, y + row * scale, scale, scale, color);
          }
        }
      }
      cursorX += 6 * scale;
      if (cursorX > this.width - 12) break;
    }
  }

  toPngBytes(): Uint8Array {
    return encodeRgbaToPng(this.width, this.height, this.rgba);
  }
}

export interface PdfDrawBox {
  x: number;
  y: number;
  w: number;
  h: number;
  label?: string;
}

export interface PdfPageSpec {
  title: string;
  subtitle?: string;
  lines: string[];
  boxes?: PdfDrawBox[];
}

function escapePdfText(input: string): string {
  return input
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

/**
 * Pure TypeScript A5 PDF 1.4 generator (420pt x 595pt). Zero native modules, zero network calls.
 */
export function buildA5PdfDocument(pages: PdfPageSpec[]): Uint8Array {
  const safePages: PdfPageSpec[] =
    pages.length > 0 ? pages : [{ title: 'Tap a Day Memory Book', lines: ['No entries in range.'] }];

  const objects: string[] = [];
  const addObj = (body: string) => {
    objects.push(body);
    return objects.length; // 1-indexed object number
  };

  const fontId = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  const boldFontId = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>');
  const pagesNodeId = addObj('PAGES_PLACEHOLDER');
  const pageIds: number[] = [];

  for (const p of safePages) {
    const cmds: string[] = [];
    // Soft warm paper background
    cmds.push('0.98 0.97 0.95 rg 0 0 420 595 re f');
    // Ruled left margin line
    cmds.push('0.93 0.55 0.66 RG 1 w 38 24 m 38 571 l S');
    // Header title
    cmds.push(`0.10 0.10 0.10 rg BT /F2 15 Tf 48 552 Td (${escapePdfText(p.title.slice(0, 62))}) Tj ET`);
    if (p.subtitle) {
      cmds.push(`0.42 0.38 0.35 rg BT /F1 9 Tf 48 536 Td (${escapePdfText(p.subtitle.slice(0, 80))}) Tj ET`);
    }

    let cursorY = 510;
    for (const line of p.lines) {
      if (cursorY < 48) break;
      const chunks = line.match(/.{1,68}/g) ?? [''];
      for (const chunk of chunks) {
        if (cursorY < 48) break;
        cmds.push(`0.14 0.14 0.14 rg BT /F1 10 Tf 48 ${cursorY} Td (${escapePdfText(chunk)}) Tj ET`);
        cursorY -= 15;
      }
    }

    if (p.boxes) {
      for (const b of p.boxes) {
        // Convert top-down coordinates to PDF bottom-up A5 coordinates
        const pdfY = Math.max(24, 595 - b.y - b.h);
        cmds.push(
          `0.82 0.80 0.75 RG 0.96 0.95 0.92 rg 0.8 w ${b.x.toFixed(1)} ${pdfY.toFixed(1)} ${b.w.toFixed(1)} ${b.h.toFixed(1)} re B`,
        );
        if (b.label) {
          cmds.push(
            `0.30 0.30 0.30 rg BT /F1 8 Tf ${(b.x + 6).toFixed(1)} ${(pdfY + 8).toFixed(1)} Td (${escapePdfText(b.label.slice(0, 28))}) Tj ET`,
          );
        }
      }
    }

    const stream = cmds.join('\n');
    const contentId = addObj(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
    const pageId = addObj(
      `<< /Type /Page /Parent ${pagesNodeId} 0 R /MediaBox [0 0 420 595] /Resources << /Font << /F1 ${fontId} 0 R /F2 ${boldFontId} 0 R >> >> /Contents ${contentId} 0 R >>`,
    );
    pageIds.push(pageId);
  }

  objects[pagesNodeId - 1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;
  const catalogId = addObj(`<< /Type /Catalog /Pages ${pagesNodeId} 0 R >>`);

  let pdfStr = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (let i = 0; i < objects.length; i++) {
    offsets.push(pdfStr.length);
    pdfStr += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
  }
  const xrefPos = pdfStr.length;
  pdfStr += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    pdfStr += `${offsets[i].toString().padStart(10, '0')} 00000 n \n`;
  }
  pdfStr += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefPos}\n%%EOF`;

  const out = new Uint8Array(pdfStr.length);
  for (let i = 0; i < pdfStr.length; i++) {
    out[i] = pdfStr.charCodeAt(i) & 0xff;
  }
  return out;
}
