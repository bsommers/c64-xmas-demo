// core.js — the "machine": a 320x200 16-colour indexed screen with a raster-addressable border.
// Pure JS, no DOM. Runs identically in the browser and in Node (for headless rendering).

export const W = 320, H = 200;          // visible screen
export const BW = 384, BH = 272;        // screen + border
export const BX = 32, BY = 36;          // border offsets
export const FPS = 50;                  // PAL
export const TAU = Math.PI * 2;

// Colodore-ish C64 palette
export const PALETTE = [
  [0, 0, 0], [255, 255, 255], [129, 51, 56], [117, 206, 200], [142, 60, 151], [86, 172, 77],
  [46, 44, 155], [237, 241, 113], [142, 80, 41], [85, 56, 0], [196, 108, 113], [74, 74, 74],
  [123, 123, 123], [169, 255, 159], [112, 109, 235], [178, 178, 178],
];
export const COLOR_NAMES = {
  black: 0, white: 1, red: 2, cyan: 3, purple: 4, green: 5, blue: 6, yellow: 7, orange: 8, brown: 9,
  lightred: 10, pink: 10, darkgrey: 11, darkgray: 11, grey: 12, gray: 12, lightgreen: 13,
  lightblue: 14, lightgrey: 15, lightgray: 15,
};
// Named colour ramps (classic luminance-ordered raster bar gradients)
export const RAMPS = {
  red: [9, 2, 10, 15, 1, 15, 10, 2, 9],
  green: [11, 5, 13, 1, 13, 5, 11],
  blue: [6, 14, 3, 1, 3, 14, 6],
  gold: [9, 8, 7, 1, 7, 8, 9],
  purple: [6, 4, 10, 15, 1, 15, 10, 4, 6],
  grey: [11, 12, 15, 1, 15, 12, 11],
  ice: [6, 14, 3, 13, 1, 13, 3, 14, 6],
  fire: [0, 9, 2, 8, 10, 7, 1],
  xmas: [2, 10, 1, 13, 5, 13, 1, 10],
  rainbow: [2, 8, 7, 13, 5, 3, 14, 4, 10],
  candy: [2, 2, 1, 1],
  pumpkin: [9, 8, 7, 8, 9, 0],
  slime: [0, 11, 5, 13, 5, 11],
  love: [2, 10, 1, 10, 2, 4],
  party: [4, 14, 3, 13, 7, 10],
  usa: [2, 2, 1, 1, 6, 6, 1, 1],
};

export const mod = (a, n) => ((a % n) + n) % n;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// Table-based trig: quantised so results are bit-identical on every JS engine.
const ST = new Float64Array(4096);
for (let i = 0; i < 4096; i++) ST[i] = Math.round(Math.sin((i / 4096) * TAU) * 65536) / 65536;
export const sin = (a) => ST[mod(Math.round(a * 651.8986469044033), 4096)];
export const cos = (a) => ST[mod(Math.round(a * 651.8986469044033) + 1024, 4096)];

// Stateless integer hash → every "random" value is a pure function of its inputs.
export function hash(a, b = 0, c = 0, d = 0) {
  let h = Math.imul(a | 0, 0x9e3779b1) ^ Math.imul(b | 0, 0x85ebca6b) ^ Math.imul(c | 0, 0xc2b2ae35) ^ Math.imul(d | 0, 0x27d4eb2f);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return (h ^ (h >>> 15)) >>> 0;
}
export const rnd = (a, b, c, d) => hash(a, b, c, d) / 4294967296;
export function strHash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; }

export const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

// 5x7 glyphs (rendered bold into an 8x8 cell). 7 rows x 2 hex digits each.
const F = {
  A: '0E11111F111111', B: '1E11111E11111E', C: '0E11101010110E', D: '1E11111111111E', E: '1F10101E10101F',
  F: '1F10101E101010', G: '0E11101711110F', H: '1111111F111111', I: '0E04040404040E', J: '0702020202120C',
  K: '11121418141211', L: '1010101010101F', M: '111B1515111111', N: '11191513111111', O: '0E11111111110E',
  P: '1E11111E101010', Q: '0E11111115120D', R: '1E11111E141211', S: '0F10100E01011E', T: '1F040404040404',
  U: '1111111111110E', V: '11111111110A04', W: '11111115151B11', X: '11110A040A1111', Y: '11110A04040404',
  Z: '1F01020408101F',
  0: '0E11131519110E', 1: '040C040404040E', 2: '0E11010204081F', 3: '1F02040201110E', 4: '02060A121F0202',
  5: '1F101E0101110E', 6: '0608101E11110E', 7: '1F010204080808', 8: '0E11110E11110E', 9: '0E11110F01020C',
  '!': '04040404040004', '"': '0A0A0A00000000', '#': '0A0A1F0A1F0A0A', $: '040F140E051E04', '%': '18190204081303',
  '&': '0C12140815120D', "'": '04040800000000', '(': '02040808080402', ')': '08040202020408', '*': '0004150E150400',
  '+': '0004041F040400', ',': '000000000C0408', '-': '0000001F000000', '.': '00000000000C0C', '/': '00010204081000',
  ':': '000C0C000C0C00', ';': '000C0C000C0408', '<': '02040810080402', '=': '00001F001F0000', '>': '08040201020408',
  '?': '0E110102040004', '@': '0E11010D15150E', _: '0000000000001F',
  '♥': '000A1F1F0E0400', '★': '04041F0E0A1100', '♪': '040605040C1C08', '█': '1F1F1F1F1F1F1F',
};
export const FONT = {};
for (const k in F) FONT[k] = F[k].match(/../g).map((h) => parseInt(h, 16));

export class Screen {
  constructor() { this.px = new Uint8Array(W * H); this.border = new Uint8Array(BH); }
  clear(c = 0) { this.px.fill(c); }
  setBorder(c) { this.border.fill(c); }
  pset(x, y, c) { x = Math.floor(x); y = Math.floor(y); if (x >= 0 && x < W && y >= 0 && y < H) this.px[y * W + x] = c; }
  get(x, y) { x = Math.floor(x); y = Math.floor(y); return x >= 0 && x < W && y >= 0 && y < H ? this.px[y * W + x] : 0; }
  hline(x0, x1, y, c) {
    y = Math.floor(y); if (y < 0 || y >= H) return;
    x0 = Math.max(0, Math.floor(x0)); x1 = Math.min(W - 1, Math.floor(x1));
    if (x1 >= x0) this.px.fill(c, y * W + x0, y * W + x1 + 1);
  }
  rect(x, y, w, h, c) { x = Math.floor(x); y = Math.floor(y); w = Math.floor(w); h = Math.floor(h); for (let i = 0; i < h; i++) this.hline(x, x + w - 1, y + i, c); }
  // ordered-dither a rectangle: level 0..16 = coverage
  dither(x, y, w, h, c, level) {
    x = Math.floor(x); y = Math.floor(y);
    for (let j = Math.max(0, y); j < Math.min(H, y + h); j++)
      for (let i = Math.max(0, x); i < Math.min(W, x + w); i++)
        if (BAYER[(j & 3) * 4 + (i & 3)] < level) this.px[j * W + i] = c;
  }
  disc(cx, cy, r, c) {
    cx = Math.floor(cx); cy = Math.floor(cy);
    for (let dy = -Math.floor(r); dy <= r; dy++) { const dx = Math.floor(Math.sqrt(r * r - dy * dy)); this.hline(cx - dx, cx + dx, cy + dy, c); }
  }
  line(x0, y0, x1, y1, c) {
    x0 = Math.floor(x0); y0 = Math.floor(y0); x1 = Math.floor(x1); y1 = Math.floor(y1);
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let e = dx + dy;
    for (let n = 0; n < 2000; n++) {
      this.pset(x0, y0, c); if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; }
    }
  }
  // sprite = array of strings; each char is a hex colour digit, '.' is transparent
  sprite(rows, x, y, o = {}) {
    const sc = o.scale || 1; x = Math.floor(x); y = Math.floor(y);
    for (let j = 0; j < rows.length; j++) {
      const row = rows[j], n = row.length;
      for (let i = 0; i < n; i++) {
        const ch = row[o.flip ? n - 1 - i : i]; if (ch === '.') continue;
        let c = parseInt(ch, 16);
        if (o.tint >= 0) c = o.tint; else if (o.map && o.map[c] !== undefined) c = o.map[c];
        if (sc === 1) this.pset(x + i, y + j, c); else this.rect(x + i * sc, y + j * sc, sc, sc, c);
      }
    }
  }
  // text in the built-in font. opts: scale, ramp (per-pixel-row colours), rampShift, bold
  text(str, x, y, c, o = {}) {
    const sc = o.scale || 1, bold = o.bold !== false; x = Math.floor(x); y = Math.floor(y);
    let n = 0;
    for (const ch0 of String(str)) {
      const g = FONT[ch0] || FONT[ch0.toUpperCase()], gx = x + n * 8 * sc; n++;
      if (!g || gx > W || gx < -8 * sc) continue;
      for (let r = 0; r < 7; r++) {
        const bits = g[r]; if (!bits) continue;
        const col = o.ramp ? o.ramp[mod(r + (o.rampShift || 0), o.ramp.length)] : c;
        for (let b = 0; b < 5; b++) if (bits & (16 >> b)) this.rect(gx + (1 + b) * sc, y + r * sc, bold ? 2 * sc : sc, sc, col);
      }
    }
  }
}

const PAL32 = new Uint32Array(16);
PALETTE.forEach(([r, g, b], i) => { PAL32[i] = (0xff000000 | (b << 16) | (g << 8) | r) >>> 0; });
// Compose screen + border into a BW x BH RGBA buffer (Uint8ClampedArray / Uint8Array of BW*BH*4).
export function toRGBA(s, out) {
  const o = new Uint32Array(out.buffer, out.byteOffset, BW * BH);
  for (let y = 0; y < BH; y++) {
    const b = PAL32[s.border[y] & 15], r = y * BW, sy = y - BY;
    if (sy < 0 || sy >= H) { o.fill(b, r, r + BW); continue; }
    o.fill(b, r, r + BX); o.fill(b, r + BX + W, r + BW);
    const sr = sy * W;
    for (let x = 0; x < W; x++) o[r + BX + x] = PAL32[s.px[sr + x] & 15];
  }
  return out;
}

// Old-school palette fade: step every colour down the luminance ladder.
const LUM = [0, 6, 9, 11, 2, 4, 8, 12, 14, 5, 10, 15, 3, 7, 13, 1];
const LPOS = []; LUM.forEach((c, i) => { LPOS[c] = i; });
export function applyFade(s, level) { // level 0 (none) .. 8 (black)
  if (level <= 0) return;
  const t = new Uint8Array(16);
  for (let c = 0; c < 16; c++) t[c] = LUM[Math.max(0, LPOS[c] - level * 2)];
  const p = s.px; for (let i = 0; i < p.length; i++) p[i] = t[p[i]];
  const b = s.border; for (let i = 0; i < b.length; i++) b[i] = t[b[i]];
}
