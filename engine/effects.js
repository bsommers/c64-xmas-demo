// effects.js — the effect library. Every effect is a PURE function of (params, frame, seed):
// no hidden state, so any frame of any demo can be rendered on its own, in any order.
//
// draw(s, p, c):  s = Screen, p = resolved params, c = context:
//   c.f   frame number inside the scene      c.t    seconds inside the scene
//   c.len scene length in frames             c.gf   global frame
//   c.kick 1→0 pulse on every musical beat   c.lv   [lead, arp, bass, drums] levels 0..1
//   c.r(i, k) deterministic random 0..1 for item i / channel k (depends on demo seed + layer seed)
import { W, H, BH, BY, TAU, sin, cos, mod, clamp, BAYER, hash, rnd } from './core.js';
import { SPR } from './sprites.js';

export const FX = {};
const N = (d, doc, min = -1e4, max = 1e4) => ({ t: 'num', d, doc, min, max });
// A colour param accepts "none" (transparent) only when its default is none or it says so.
const C = (d, doc, none = d === -1) => ({ t: 'color', d, doc, none });
const CS = (d, doc) => ({ t: 'colors', d, doc });
const RS = (d, doc) => ({ t: 'ramps', d, doc });
const S = (d, doc) => ({ t: 'str', d, doc });
const B = (d, doc) => ({ t: 'bool', d, doc });
const E = (d, opts, doc) => ({ t: 'enum', d, opts, doc });
const A = (d, doc, check) => ({ t: 'any', d, doc, check });
const isStrs = (v) => Array.isArray(v) && v.length > 0 && v.length <= 64 && v.every((x) => typeof x === 'string');
const strList = (v) => (isStrs(v) ? null : 'expected a non-empty list of strings');
const strOrList = (v) => (typeof v === 'string' || isStrs(v) ? null : 'expected a string or a list of strings');
const xPos = (v) => (v === 'center' || (typeof v === 'number' && Number.isFinite(v)) ? null : 'expected "center" or a number');
// Limits for parameters that drive loop counts or step sizes, by name (measured with the fuzz test:
// values outside these hang or crawl). A range given directly to N() wins.
const LIMITS = { cell: [1, 64], count: [0, 5000], scale: [1, 32], spacing: [4, 1e4], slot: [8, 1e4], minH: [1, 400], maxH: [1, 400], strands: [0, 16], sparks: [0, 500], reindeer: [0, 12], cars: [0, 20], bars: [1, 64] };
function fx(name, group, doc, params, draw) {
  for (const k in params) { const d = params[k]; if (d.t === 'num' && d.min === -1e4 && d.max === 1e4 && LIMITS[k]) [d.min, d.max] = LIMITS[k]; }
  FX[name] = { name, group, doc, params, draw };
}
// Sprite lookup: the demo's own sprites (c.spr) first, then the built-in table.
const spr = (c, name) => (c.spr && Object.hasOwn(c.spr, name) ? c.spr[name] : Object.hasOwn(SPR, name) ? SPR[name] : SPR.star);

// ───────────────────────── backgrounds ─────────────────────────
fx('fill', 'background', 'Fill a horizontal band of the screen with one colour.',
  { color: C(0, 'fill colour'), y0: N(0, 'top'), y1: N(200, 'bottom') },
  (s, p) => s.rect(0, p.y0, W, p.y1 - p.y0, p.color));

fx('sky', 'background', 'Dithered vertical colour gradient (night skies, sunsets).',
  { colors: CS([0, 6, 14], 'gradient colours, top to bottom'), y0: N(0, 'top'), y1: N(200, 'bottom') },
  (s, p) => {
    const n = p.colors.length - 1, h = p.y1 - p.y0;
    for (let y = Math.max(0, Math.floor(p.y0)); y < Math.min(H, p.y1); y++) {
      if (n < 1) { s.hline(0, W - 1, y, p.colors[0]); continue; }
      const v = ((y - p.y0) / h) * n, i = Math.min(n - 1, Math.floor(v)), lvl = Math.floor((v - i) * 17);
      for (let x = 0; x < W; x++) s.px[y * W + x] = BAYER[(y & 3) * 4 + (x & 3)] < lvl ? p.colors[i + 1] : p.colors[i];
    }
  });

fx('stars', 'background', 'Twinkling static stars.',
  { count: N(60, 'number of stars'), y1: N(120, 'lowest y'), colors: CS([1, 15, 12, 11], 'twinkle colours bright→dim'), twinkle: N(1, 'twinkle speed (0 = static)') },
  (s, p, c) => {
    const n = p.colors.length;
    for (let i = 0; i < p.count; i++) {
      const x = Math.floor(c.r(i, 1) * W), y = Math.floor(c.r(i, 2) * p.y1);
      let k = p.twinkle ? Math.floor((c.f * p.twinkle + c.r(i, 3) * 600) / 7) % (n * 2) : i % n;
      if (k >= n) k = 2 * n - 1 - k;
      s.pset(x, y, p.colors[k]);
      if (i % 7 === 0 && k === 0) { s.pset(x - 1, y, p.colors[1 % n]); s.pset(x + 1, y, p.colors[1 % n]); s.pset(x, y - 1, p.colors[1 % n]); s.pset(x, y + 1, p.colors[1 % n]); }
    }
  });

fx('starfield', 'background', 'Moving starfield: sideways parallax or 3D warp.',
  { count: N(80, 'number of stars'), speed: N(1, 'speed'), mode: E('left', ['left', 'right', 'warp'], 'direction'), colors: CS([11, 12, 15, 1], 'colours far→near'), y0: N(0, 'top'), y1: N(200, 'bottom') },
  (s, p, c) => {
    const n = p.colors.length;
    for (let i = 0; i < p.count; i++) {
      if (p.mode === 'warp') {
        const z = 1 - mod(c.r(i, 3) + c.f * p.speed * 0.006, 1) * 0.96;
        const x = 160 + ((c.r(i, 1) - 0.5) * 70) / z, y = (p.y0 + p.y1) / 2 + ((c.r(i, 2) - 0.5) * 50) / z;
        if (y >= p.y0 && y < p.y1) s.pset(x, y, p.colors[clamp(Math.floor((1 - z) * n * 1.2), 0, n - 1)]);
      } else {
        const l = i % 3, d = p.mode === 'left' ? -1 : 1;
        const x = mod(c.r(i, 1) * W + d * c.f * p.speed * (l + 1) * 0.6, W), y = p.y0 + c.r(i, 2) * (p.y1 - p.y0);
        s.pset(x, y, p.colors[Math.min(n - 1, l + (n > 3 ? 1 : 0))]);
      }
    }
  });

fx('moon', 'background', 'A moon (full or crescent) with craters.',
  { x: N(250, 'centre x'), y: N(40, 'centre y'), r: N(16, 'radius'), color: C(1, 'colour'), shade: C(15, 'crater colour'), crescent: B(false, 'draw as crescent'), sky: C(0, 'sky colour (used to carve the crescent)'), glow: C(-1, 'halo colour, none to disable') },
  (s, p) => {
    if (p.glow >= 0) for (let dy = -p.r - 6; dy <= p.r + 6; dy++) for (let dx = -p.r - 6; dx <= p.r + 6; dx++) {
      const d = Math.sqrt(dx * dx + dy * dy); if (d < p.r + 6 && BAYER[((p.y + dy) & 3) * 4 + ((p.x + dx) & 3)] < (p.r + 6 - d) * 1.6) s.pset(p.x + dx, p.y + dy, p.glow);
    }
    s.disc(p.x, p.y, p.r, p.color);
    if (p.crescent) s.disc(p.x + p.r * 0.45, p.y - p.r * 0.15, p.r * 0.85, p.sky);
    else { s.disc(p.x - p.r * 0.35, p.y - p.r * 0.25, p.r * 0.2, p.shade); s.disc(p.x + p.r * 0.3, p.y + p.r * 0.35, p.r * 0.26, p.shade); s.disc(p.x + p.r * 0.2, p.y - p.r * 0.5, p.r * 0.12, p.shade); }
  });

fx('ground', 'background', 'Rolling ground / snowy hills with a highlighted top edge. Scrolls for parallax.',
  { y: N(160, 'average top y'), bottom: N(200, 'bottom y'), color: C(1, 'main colour'), shade: C(15, 'shading colour'), amp: N(6, 'hill height'), wavelength: N(90, 'hill width'), speed: N(0, 'scroll px/frame') },
  (s, p, c) => {
    for (let x = 0; x < W; x++) {
      const o = x + c.f * p.speed + c.r(0, 9) * 500;
      const top = Math.floor(p.y + sin((o / p.wavelength) * TAU) * p.amp + sin((o / p.wavelength) * TAU * 2.7 + 1) * p.amp * 0.4);
      for (let y = Math.max(0, top); y < Math.min(H, p.bottom); y++) {
        const d = y - top;
        s.px[y * W + x] = d > 3 && BAYER[(y & 3) * 4 + (x & 3)] < Math.min(9, d - 2) ? p.shade : p.color;
      }
    }
  });

fx('rasterbars', 'background', 'Sine-bouncing copper/raster bars, on the screen, in the border, or both.',
  { count: N(5, 'number of bars'), ramps: RS(['red', 'green', 'gold'], 'colour ramps (names or colour lists), cycled per bar'), y: N(100, 'centre y'), amp: N(60, 'vertical travel'), speed: N(0.04, 'speed'), spread: N(0.5, 'phase gap between bars'), thick: N(2, 'scanlines per ramp step'), target: E('screen', ['screen', 'border', 'both'], 'where to draw') },
  (s, p, c) => {
    for (let i = 0; i < p.count; i++) {
      const ramp = p.ramps[i % p.ramps.length], yc = p.y + sin(c.f * p.speed + i * p.spread) * p.amp;
      for (let j = 0; j < ramp.length * p.thick; j++) {
        const y = Math.floor(yc - (ramp.length * p.thick) / 2 + j), col = ramp[Math.floor(j / p.thick)];
        if (p.target !== 'border') s.hline(0, W - 1, y, col);
        if (p.target !== 'screen' && y + BY >= 0 && y + BY < BH) s.border[y + BY] = col;
      }
    }
  });

fx('borderFx', 'background', 'Border tricks: tape-loading stripes, scrolling colour cycle, or a flash on every beat.',
  { mode: E('loading', ['loading', 'cycle', 'beat'], 'effect'), colors: CS([6, 14, 3, 1, 7, 8, 2, 4, 0, 5], 'colours'), size: N(5, 'stripe height'), speed: N(1, 'speed') },
  (s, p, c) => {
    const n = p.colors.length;
    for (let y = 0; y < BH; y++) {
      if (p.mode === 'loading') s.border[y] = p.colors[hash(Math.floor((y + rnd(c.f, 1) * 40) / p.size), Math.floor(c.f * p.speed)) % n];
      else if (p.mode === 'cycle') s.border[y] = p.colors[mod(Math.floor(y / p.size + c.f * p.speed * 0.25), n)];
      else if (c.kick > 0.6) s.border[y] = p.colors[Math.floor(c.gf / 25) % n];
    }
  });

fx('plasma', 'background', 'Classic char-cell colour plasma.',
  { colors: CS('xmas', 'colour ramp'), cell: N(4, 'cell size in px (8 = authentic char plasma)'), speed: N(1, 'speed'), zoom: N(1, 'pattern zoom'), y0: N(0, 'top'), y1: N(200, 'bottom') },
  (s, p, c) => {
    const n = p.colors.length, t = c.f * 0.03 * p.speed, z = p.zoom * p.cell * 0.25, cw = W / p.cell, chh = (p.y1 - p.y0) / p.cell;
    for (let cy = 0; cy < chh; cy++) for (let cx = 0; cx < cw; cx++) {
      const dx = cx - cw / 2, dy = cy - chh / 2;
      const v = sin(cx * 0.11 * z + t) + sin(cy * 0.13 * z - t * 1.3) + sin((cx + cy) * 0.07 * z + t * 0.7) + sin(Math.sqrt(dx * dx + dy * dy) * 0.15 * z - t * 1.7);
      s.rect(cx * p.cell, p.y0 + cy * p.cell, p.cell, Math.min(p.cell, p.y1 - p.y0 - cy * p.cell), p.colors[mod(Math.floor(((v + 4) / 8) * n * 2), n)]);
    }
  });

const SPRTEX = ['checker', 'candy', 'rings'];
fx('rotozoom', 'background', 'Rotating, zooming tiled texture (checker, candy stripes, rings, or any sprite name).',
  { texture: S('checker', 'checker | candy | rings | <sprite name>'), colors: CS([2, 1], 'texture colours (sprite textures use colors[0] as background)'), speed: N(1, 'speed'), cell: N(2, 'pixel block size'), y0: N(0, 'top'), y1: N(200, 'bottom') },
  (s, p, c) => {
    const a = c.f * 0.02 * p.speed, z = 1.3 + sin(c.f * 0.027 * p.speed) * 0.8, ca = cos(a) * z, sa = sin(a) * z, n = p.colors.length;
    const tex = SPRTEX.includes(p.texture) ? null : spr(c, p.texture);
    for (let y = p.y0; y < p.y1; y += p.cell) for (let x = 0; x < W; x += p.cell) {
      const dx = x - 160, dy = y - (p.y0 + p.y1) / 2, u = dx * ca - dy * sa + c.f * p.speed, v = dx * sa + dy * ca + c.f * 0.5;
      let col;
      if (tex) { const ch = tex[mod(Math.floor(v / 3), tex.length)][mod(Math.floor(u / 3), 8)] || '.'; col = ch === '.' ? p.colors[0] : parseInt(ch, 16); }
      else if (p.texture === 'candy') col = p.colors[mod(Math.floor((u + v) / 10), n)];
      else if (p.texture === 'rings') col = p.colors[mod(Math.floor(Math.sqrt(u * u + v * v) / 10), n)];
      else col = p.colors[mod(Math.floor(u / 24) + Math.floor(v / 24), n)];
      s.rect(x, y, p.cell, Math.min(p.cell, p.y1 - y), col);
    }
  });

function noise(x, y, seed) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = rnd(xi, yi, seed), b = rnd(xi + 1, yi, seed), d = rnd(xi, yi + 1, seed), e = rnd(xi + 1, yi + 1, seed);
  return a + (b - a) * u + (d - a) * v + (a - b - d + e) * u * v;
}
fx('fire', 'background', 'Flickering flames in a rectangle (first ramp colour is transparent).',
  { x: N(0, 'left'), y: N(120, 'top'), w: N(320, 'width'), h: N(80, 'height'), colors: CS('fire', 'heat ramp, cold→hot'), cell: N(4, 'cell size'), speed: N(1, 'speed') },
  (s, p, c) => {
    const n = p.colors.length, cols = Math.ceil(p.w / p.cell), rows = Math.ceil(p.h / p.cell);
    for (let cy = 0; cy < rows; cy++) for (let cx = 0; cx < cols; cx++) {
      const rel = (cy + 1) / rows, edge = 1 - Math.abs((cx + 0.5) / cols - 0.5) * 1.2;
      const v = noise(cx * 0.45, cy * 0.4 + c.f * 0.14 * p.speed, 7) * 0.65 + noise(cx * 0.9, cy * 0.8 + c.f * 0.27 * p.speed, 9) * 0.35;
      const i = clamp(Math.floor((v * 1.9 * rel * rel * edge + rel * 0.25) * n - 0.6), 0, n - 1);
      if (i > 0) s.rect(p.x + cx * p.cell, p.y + cy * p.cell, p.cell, p.cell, p.colors[i]);
    }
  });

// ───────────────────────── scenery ─────────────────────────
function fir(s, x, base, h, o) {
  const body = o.body ?? 5, hi = o.hi ?? 13, tiers = Math.max(3, Math.round(h / 14)), tw = h * 0.36;
  const trunk = Math.max(2, Math.floor(h * 0.1)), tr = Math.max(1, Math.floor(h / 24));
  s.rect(x - tr, base - trunk, tr * 2 + 1, trunk, 9);
  const top = base - h, fh = h - trunk, th = (fh / tiers) * 1.4;
  for (let j = 0; j < tiers; j++) {
    const ay = top + (j * (fh - th)) / (tiers - 1), hwm = tw * (0.4 + (0.6 * (j + 1)) / tiers);
    for (let row = 0; row < th; row++) {
      const yy = Math.floor(ay + row), hw = Math.floor((row / th) * hwm);
      s.hline(x - hw, x + hw, yy, body);
      for (let xx = x + Math.floor(hw * 0.35); xx <= x + hw; xx++) if ((xx + yy) & 1) s.pset(xx, yy, o.dark ?? 0);
      if (hw > 1 && (yy & 1)) s.pset(x - hw + 1, yy, hi);
      if (o.snow && row >= th - 2) for (let xx = x - hw; xx <= x + hw; xx++) if (rnd(Math.floor(xx / 3), j, o.id) < 0.6) s.pset(xx, yy, 1);
    }
  }
  if (o.lights) {
    const cols = [2, 7, 14, 10, 3, 1], nl = Math.floor(h / 3);
    for (let i = 0; i < nl; i++) {
      const tf = 0.18 + 0.78 * rnd(i, 1, o.id), yy = top + tf * fh, xx = x + (rnd(i, 2, o.id) * 2 - 1) * tf * tw * 0.8;
      if ((Math.floor(o.f / 9) + i) % 3 === 0) continue;
      const col = cols[(i + Math.floor(o.f / 27)) % cols.length];
      if (h > 80) s.rect(xx, yy, 2, 2, col); else s.pset(xx, yy, col);
    }
  }
  return { top, tw, fh };
}

fx('trees', 'scenery', 'A scrolling row of fir trees (optionally snow-capped and lit).',
  { y: N(165, 'base y'), spacing: N(46, 'distance between trees'), minH: N(30, 'min height'), maxH: N(60, 'max height'), speed: N(0.5, 'scroll px/frame'), snow: B(true, 'snow caps'), lights: B(false, 'fairy lights'), color: C(5, 'foliage'), highlight: C(13, 'highlight') },
  (s, p, c) => {
    const off = c.f * p.speed, k0 = Math.floor(off / p.spacing) - 2, k1 = k0 + Math.ceil(W / p.spacing) + 4;
    for (let k = k0; k <= k1; k++) {
      const x = Math.floor(k * p.spacing - off + c.r(k, 1) * p.spacing * 0.6), h = Math.floor(p.minH + c.r(k, 2) * (p.maxH - p.minH));
      fir(s, x, p.y + Math.floor(c.r(k, 3) * 4), h, { snow: p.snow, lights: p.lights, f: c.f, id: hash(k, c.seed), body: p.color, hi: p.highlight });
    }
  });

fx('bigTree', 'scenery', 'One big decorated Christmas tree: star, garland, baubles, twinkling lights and gifts.',
  { x: N(160, 'centre x'), y: N(185, 'base y'), h: N(150, 'height'), star: B(true, 'star on top'), garland: B(true, 'garland'), baubles: B(true, 'baubles'), lights: B(true, 'fairy lights'), gifts: B(true, 'gifts underneath'), snow: B(false, 'snow caps') },
  (s, p, c) => {
    const t = fir(s, p.x, p.y, p.h, { snow: p.snow, lights: p.lights, f: c.f, id: c.seed, dark: 0 });
    if (p.garland) for (let i = 0; i < 260; i++) {
      const tt = 0.12 + (0.84 * i) / 260, x = p.x + sin(tt * 26) * tt * t.tw * 0.86, y = t.top + tt * t.fh + cos(tt * 26) * 2;
      s.pset(x, y, i % 6 === 0 ? [2, 14, 10, 3][(Math.floor(i / 6) + Math.floor(c.f / 10)) % 4] : 7);
    }
    if (p.baubles) for (let i = 0; i < Math.floor(p.h / 8); i++) {
      const tf = 0.22 + 0.72 * c.r(i, 1), x = p.x + (c.r(i, 2) * 2 - 1) * tf * t.tw * 0.75, y = t.top + tf * t.fh, r = p.h > 110 ? 3 : 2;
      s.disc(x, y, r, [2, 7, 14, 10, 3, 4][i % 6]); s.pset(x - 1, y - 1, 1);
    }
    if (p.star) { const sc = p.h > 90 ? 2 : 1; s.sprite(SPR.star, p.x - 3.5 * sc, t.top - 5 * sc, { scale: sc, tint: c.kick > 0.6 || (c.f >> 3) & 1 ? 7 : 1 }); }
    if (p.gifts) {
      const sc = p.h > 90 ? 2 : 1, maps = [{}, { 2: 14, 7: 1 }, { 2: 5, 7: 2 }, { 2: 4, 7: 7 }, { 2: 7, 7: 2 }];
      [-4.2, -2.2, 1.3, 3.1, -0.4].forEach((o, i) => s.sprite(SPR.gift, p.x + o * 8 * sc, p.y - 8 * sc + (i === 4 ? 2 : 0), { scale: sc, map: maps[i] }));
    }
  });

fx('town', 'scenery', 'A scrolling old-town street: gabled row houses, lit windows, church, street lamps, chimney smoke.',
  { y: N(165, 'ground line'), speed: N(0.3, 'scroll px/frame (0 = static)'), slot: N(36, 'building width'), minH: N(30, 'min height'), maxH: N(70, 'max height'), colors: CS([2, 8, 12, 4, 9, 11], 'wall colours'), roofs: CS([11, 9, 2], 'roof colours'), lit: C(7, 'lit window colour'), windows: N(0.6, 'fraction of windows lit'), snow: B(true, 'snow on roofs'), church: N(7, 'every Nth building is a church (0 = none)'), lamps: B(true, 'street lamps'), smoke: B(true, 'chimney smoke'), silhouette: B(false, 'draw as flat far-away silhouette'), color: C(11, 'silhouette colour') },
  (s, p, c) => {
    const off = c.f * p.speed + Math.floor(c.r(0, 99) * 1000) * p.slot, k0 = Math.floor(off / p.slot) - 1, k1 = k0 + Math.ceil(W / p.slot) + 2, sil = p.silhouette, y = p.y;
    for (let k = k0; k <= k1; k++) {
      const bx = Math.floor(k * p.slot - off), w = p.slot, id = hash(k, c.seed, 5);
      const R = (i) => rnd(id, i);
      if (p.church && mod(k, p.church) === 0) {
        const h = p.maxH + 14, wall = sil ? p.color : 12, roof = sil ? p.color : 11, cx = bx + w / 2, tw = Math.min(18, w - 6);
        s.rect(bx, y - h * 0.5, w, h * 0.5, wall);
        for (let i = 0; i < 6; i++) s.hline(bx - 1 + i, bx + w - i, y - h * 0.5 - 1 - i, i === 5 && p.snow && !sil ? 1 : roof);
        s.rect(cx - tw / 2, y - h, tw, h, wall);
        for (let i = 0; i < tw; i++) { const hw = Math.floor((tw / 2) * (1 - i / tw)); s.hline(cx - hw, cx + hw - 1, y - h - 1 - i * 1.4, roof); s.hline(cx - hw, cx + hw - 1, y - h - 2 - i * 1.4, roof); if (p.snow && !sil) s.pset(cx - hw, y - h - 2 - i * 1.4, 1); }
        if (!sil) {
          s.rect(cx - 1, y - h - tw * 1.4 - 8, 2, 8, 7); s.rect(cx - 3, y - h - tw * 1.4 - 6, 6, 2, 7);
          s.disc(cx, y - h + 10, 5, 1); s.line(cx, y - h + 10, cx, y - h + 6, 0); s.line(cx, y - h + 10, cx + 3, y - h + 11, 0);
          for (let i = 0; i < 3; i++) s.rect(cx - 5 + i * 4, y - h + 22, 3, 12, [2, 7, 14][i]);
          s.rect(cx - 4, y - 14, 8, 14, 9); s.hline(cx - 3, cx + 2, y - 15, 9);
          for (let i = 0; i < 2; i++) { s.rect(bx + 3 + i * (w - 10), y - h * 0.5 + 6, 4, 9, p.lit); }
        }
        continue;
      }
      const h = Math.floor(p.minH + R(1) * (p.maxH - p.minH)), wall = sil ? p.color : p.colors[Math.floor(R(2) * p.colors.length)], roof = sil ? p.color : p.roofs[Math.floor(R(3) * p.roofs.length)], style = Math.floor(R(4) * 3);
      s.rect(bx, y - h, w, h, wall);
      if (!sil) for (let yy = y - h; yy < y; yy++) s.pset(bx + w - 1, yy, 0);
      if (style === 0) {
        for (let i = 0; i < w / 2; i++) { s.hline(bx + i, bx + w - 1 - i, y - h - 1 - i, roof); if (p.snow && !sil) { s.rect(bx + i, y - h - 2 - i, 2, 2, 1); s.rect(bx + w - 2 - i, y - h - 2 - i, 2, 2, 1); } }
      } else if (style === 1) {
        for (let st = 0; st < 4 && w - st * 8 > 4; st++) { s.rect(bx + st * 4, y - h - 4 * (st + 1), w - st * 8, 4, wall); if (p.snow && !sil) s.rect(bx + st * 4, y - h - 4 * (st + 1) - 1, w - st * 8, 2, 1); }
      } else { s.rect(bx - 1, y - h - 3, w + 2, 3, roof); if (p.snow && !sil) s.rect(bx - 1, y - h - 5, w + 2, 2, 1); }
      if (style !== 1 && R(5) < 0.7) {
        const chx = bx + w - 11, chy = y - h - (style === 0 ? 14 : 11);
        s.rect(chx, chy, 4, 9, sil ? p.color : 11); if (p.snow && !sil) s.hline(chx, chx + 3, chy - 1, 1);
        if (p.smoke && !sil) for (let j = 0; j < 4; j++) { const ph = mod(c.f / 70 + j / 4 + R(6), 1); s.disc(chx + 2 + sin(ph * 5 + k) * 3 + ph * 6, chy - 3 - ph * 22, 1 + ph * 2.5, ph > 0.6 ? 11 : 12); }
      }
      const cols = Math.floor((w - 6) / 8), rows = Math.floor((h - 16) / 12);
      for (let ry = 0; ry < rows; ry++) for (let cx = 0; cx < cols; cx++) {
        const lit = rnd(id, cx, ry, Math.floor(c.f / 150 + R(7) * 9)) < p.windows, wx = bx + 5 + cx * 8 + Math.floor((w - 6 - cols * 8) / 2), wy = y - h + 5 + ry * 12;
        if (sil) { if (lit && rnd(id, cx, ry) < 0.35) s.rect(wx + 1, wy, 2, 3, p.lit); continue; }
        s.rect(wx, wy, 4, 6, lit ? p.lit : 0); if (lit) s.hline(wx, wx + 3, wy + 3, wall);
        if (p.snow) s.hline(wx - 1, wx + 4, wy + 6, 1);
      }
      if (!sil) { s.rect(bx + w / 2 - 3, y - 11, 6, 11, wall === 9 ? 8 : 9); s.pset(bx + w / 2 + 1, y - 6, 7); }
    }
    if (p.lamps && !sil) for (let k = Math.floor(off / (p.slot * 2)) - 1; k <= Math.floor(off / (p.slot * 2)) + W / (p.slot * 2) + 1; k++) {
      const x = Math.floor(k * p.slot * 2 - off + p.slot);
      s.dither(x - 7, y - 34, 16, 16, p.lit, 3 + (rnd(k, c.f >> 3) < 0.1 ? 0 : 1));
      s.rect(x, y - 24, 2, 26, 11); s.rect(x - 2, y - 29, 6, 5, p.lit); s.hline(x - 3, x + 4, y - 30, 11); s.hline(x - 1, x + 2, y - 31, 11);
    }
  });

fx('snowman', 'scenery', 'A snowman with hat, scarf and carrot nose.',
  { x: N(270, 'centre x'), y: N(185, 'base y'), hat: C(11, 'hat colour'), scarf: C(2, 'scarf colour') },
  (s, p) => {
    const { x, y } = p;
    s.disc(x, y - 8, 9, 1); s.disc(x, y - 22, 6, 1); s.disc(x, y - 32, 5, 1);
    for (let i = 0; i < 9; i++) s.dither(x + 3, y - 16 + i * 2, 6, 2, 15, 6);
    s.rect(x - 6, y - 28, 12, 2, p.scarf); s.rect(x + 3, y - 27, 2, 7, p.scarf);
    s.pset(x - 2, y - 34, 0); s.pset(x + 2, y - 34, 0); s.hline(x, x + 4, y - 32, 8);
    s.pset(x, y - 22, 0); s.pset(x, y - 18, 0); s.pset(x, y - 10, 0);
    s.rect(x - 6, y - 38, 12, 2, p.hat); s.rect(x - 4, y - 45, 8, 7, p.hat); s.hline(x - 4, x + 3, y - 40, 2);
    s.line(x - 6, y - 23, x - 13, y - 29, 8); s.line(x + 6, y - 23, x + 13, y - 29, 8);
  });

fx('room', 'scenery', 'A cosy interior: wallpapered wall, wainscot and floorboards.',
  { wall: C(6, 'wall colour'), stripe: C(14, 'wallpaper stripe colour'), floor: C(8, 'floor colour'), floorY: N(170, 'floor line') },
  (s, p) => {
    s.rect(0, 0, W, p.floorY, p.wall);
    for (let x = 6; x < W; x += 16) for (let y = 0; y < p.floorY - 16; y++) if ((y >> 2) & 1) s.pset(x, y, p.stripe);
    s.rect(0, p.floorY - 16, W, 16, 9); s.hline(0, W - 1, p.floorY - 16, 8); s.hline(0, W - 1, p.floorY - 1, 0);
    s.rect(0, p.floorY, W, H - p.floorY, p.floor);
    for (let y = p.floorY + 5, i = 0; y < H; y += 6, i++) { s.hline(0, W - 1, y, 9); for (let x = (i * 23) % 50; x < W; x += 50) s.rect(x, y - 5, 1, 5, 9); }
  });

fx('window', 'scenery', 'A window looking out on a snowy night, with curtains.',
  { x: N(150, 'left'), y: N(30, 'top'), w: N(60, 'width'), h: N(60, 'height'), frame: C(8, 'frame colour'), curtain: C(2, 'curtain colour, none to disable', true), snow: B(true, 'falling snow outside') },
  (s, p, c) => {
    const { x, y, w, h } = p;
    s.rect(x - 3, y - 3, w + 6, h + 6, p.frame); s.rect(x, y, w, h, 0); s.dither(x, y + h / 2, w, h / 2, 6, 8);
    s.disc(x + w * 0.72, y + h * 0.25, 5, 1);
    for (let i = 0; i < w; i++) { const t = Math.floor(y + h - 8 - sin(i * 0.11 + 1) * 4); for (let yy = t; yy < y + h; yy++) s.pset(x + i, yy, 1); }
    if (p.snow) for (let i = 0; i < 26; i++) s.pset(x + mod(c.r(i, 1) * w + sin(c.f * 0.04 + i) * 3, w), y + mod(c.r(i, 2) * h + c.f * (0.25 + c.r(i, 3) * 0.3), h), 1);
    s.rect(x + w / 2 - 1, y, 2, h, p.frame); s.rect(x, y + h / 2 - 1, w, 2, p.frame);
    s.rect(x - 6, y + h + 3, w + 12, 3, 1);
    if (p.curtain >= 0) { for (let k = 0; k < 2; k++) { const cx = k ? x + w - 6 : x - 6; s.rect(cx, y - 6, 12, h + 8, p.curtain); for (let i = 2; i < 12; i += 4) s.dither(cx + i, y - 6, 1, h + 8, 0, 9); } s.rect(x - 9, y - 9, w + 18, 4, 9); }
  });

fx('fireplace', 'scenery', 'A brick fireplace with a roaring fire, stockings and candles.',
  { x: N(30, 'left'), y: N(170, 'floor y'), w: N(110, 'width'), h: N(90, 'height'), stockings: N(3, 'number of stockings'), candles: B(true, 'candles on the mantel') },
  (s, p, c) => {
    const { x, y, w, h } = p;
    s.rect(x, y - h, w, h, 2);
    for (let r = 0; r * 6 < h; r++) { s.hline(x, x + w - 1, y - h + r * 6, 9); for (let bx = x + ((r & 1) ? 7 : 0); bx < x + w; bx += 14) s.rect(bx, y - h + r * 6, 1, 6, 9); }
    const ow = Math.floor(w * 0.6), oh = Math.floor(h * 0.6), ox = x + Math.floor((w - ow) / 2);
    s.rect(ox - 2, y - oh - 2, ow + 4, oh + 2, 11); s.rect(ox, y - oh, ow, oh, 0);
    FX.fire.draw(s, { x: ox + 2, y: y - oh + 6, w: ow - 4, h: oh - 8, colors: [0, 9, 2, 8, 10, 7, 1], cell: 2, speed: 1 }, c);
    s.rect(ox + 4, y - 5, ow - 8, 3, 9); s.rect(ox + 8, y - 8, ow - 18, 3, 8);
    s.dither(x - 4, y, w + 8, 8, 8, 5 + Math.floor(rnd(c.f >> 2) * 4));
    s.rect(x - 7, y - h - 7, w + 14, 7, 8); s.hline(x - 7, x + w + 6, y - h - 7, 7); s.hline(x - 7, x + w + 6, y - h - 1, 9);
    for (let i = 0; i < p.stockings; i++) {
      const sx = x + 8 + Math.floor((i * (w - 24)) / Math.max(1, p.stockings - 1 || 1)), col = [2, 5, 14, 4][i % 4];
      s.rect(sx, y - h, 6, 3, 1); s.rect(sx, y - h + 3, 6, 8, col); s.rect(sx, y - h + 9, 10, 4, col); s.pset(sx + 3, y - h - 1, 7);
    }
    if (p.candles) for (let i = 0; i < 2; i++) {
      const cx = x + (i ? w - 6 : 4);
      s.rect(cx, y - h - 18, 3, 11, 1); s.rect(cx, y - h - 21 - (rnd(c.f >> 2, i) < 0.5 ? 1 : 0), 3, 3, 7); s.pset(cx + 1, y - h - 20, 1);
      s.dither(cx - 5, y - h - 27, 13, 12, 7, 2);
    }
  });

// ───────────────────────── characters ─────────────────────────
function person(s, x, y, o) {
  x = Math.floor(x); y = Math.floor(y);
  const k = o.child ? 0 : 1, bh = 4 + 2 * k, lh = 3 + k, by = y - lh - bh, top = by - 4, d = o.dir > 0;
  if (o.ph) { s.rect(x + 1, y - lh, 2, lh, o.legs); s.rect(x + 5, y - lh, 2, lh, o.legs); } else { s.rect(x + 2, y - lh, 2, lh, o.legs); s.rect(x + 4, y - lh, 2, lh, o.legs); }
  s.rect(x + 1, by, 6, bh, o.coat);
  s.rect(x, by + 1 + (o.ph ? 0 : 1), 1, 3, o.coat); s.rect(x + 7, by + 1 + (o.ph ? 1 : 0), 1, 3, o.coat);
  if (o.scarf >= 0) { s.hline(x + 1, x + 6, by, o.scarf); s.rect(d ? x + 1 : x + 6, by + 1, 1, 2, o.scarf); }
  s.rect(x + 2, top, 4, 4, o.skin); s.pset(d ? x + 4 : x + 3, top + 1, 0);
  if (o.sing) s.pset(d ? x + 4 : x + 3, top + 3, 0);
  const hc = o.hatc;
  if (o.hat === 'bobble') { s.rect(x + 2, top - 2, 4, 2, hc); s.hline(x + 1, x + 6, top, 1); s.pset(x + 3, top - 3, 1); s.pset(x + 4, top - 3, 1); }
  else if (o.hat === 'top') { s.rect(x + 2, top - 4, 4, 4, hc); s.hline(x + 1, x + 6, top - 1, hc); }
  else if (o.hat === 'witch') { s.hline(x, x + 7, top - 1, hc); s.rect(x + 2, top - 3, 4, 2, hc); s.rect(x + 3, top - 5, 2, 2, hc); s.pset(x + 4, top - 6, hc); }
  else if (o.hat === 'party') { s.hline(x + 2, x + 5, top - 1, hc); s.hline(x + 3, x + 4, top - 2, hc); s.rect(x + 3, top - 4, 1, 2, hc); s.pset(x + 3, top - 5, 1); }
  else if (o.hat === 'stem') { s.rect(x + 3, top - 2, 2, 2, 5); }
  if (o.carry) { const gx = d ? x + 8 : x - 4; s.rect(gx, by + 2, 4, 4, o.carry); s.hline(gx, gx + 3, by + 3, 7); s.rect(gx + 1, by + 2, 1, 4, 7); }
}
const COATS = [2, 6, 5, 4, 8, 14, 10, 12, 3, 9];
function styled(c, i, style) {
  const coat = COATS[Math.floor(c.r(i, 10) * COATS.length)], o = { coat, legs: 11, skin: 10, scarf: [1, 7, 2, 13, 3][Math.floor(c.r(i, 11) * 5)], hat: 'bobble', hatc: [2, 5, 14, 7, 4][Math.floor(c.r(i, 12) * 5)] };
  if (c.r(i, 13) < 0.25) { o.hat = 'top'; o.hatc = 11; }
  if (style === 'spooky') { const k = Math.floor(c.r(i, 14) * 3); o.scarf = -1; if (k === 0) { o.hat = 'witch'; o.hatc = 4; o.coat = 4; o.skin = 5; } else if (k === 1) { o.hat = 'stem'; o.skin = 8; o.coat = 11; } else { o.hat = 'none'; o.skin = 1; o.coat = 1; o.legs = 15; } }
  if (style === 'party') { o.hat = 'party'; o.scarf = -1; }
  if (style === 'plain') { o.hat = 'none'; o.scarf = -1; }
  return o;
}

fx('walkers', 'characters', 'Townsfolk strolling in both directions — adults, kids, gift carriers and dogs.',
  { count: N(8, 'number of people'), y: N(180, 'feet y'), spread: N(6, 'vertical spread for depth'), speed: N(0.5, 'walking speed'), style: E('winter', ['winter', 'spooky', 'party', 'plain'], 'costume set'), dogs: B(true, 'some people walk a dog') },
  (s, p, c) => {
    const order = []; for (let i = 0; i < p.count; i++) order.push([Math.floor(c.r(i, 1) * (p.spread + 1)), i]);
    order.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    for (const [dy, i] of order) {
      const dir = c.r(i, 2) < 0.5 ? -1 : 1, sp = (0.4 + c.r(i, 3) * 0.8) * p.speed * dir, span = W + 80;
      const x = Math.floor(mod(c.r(i, 4) * span + c.f * sp, span) - 40), y = p.y + dy, ph = (Math.floor(mod(c.r(i, 4) * span + c.f * Math.abs(sp), 1e6) / 3) & 1) === 1;
      const o = styled(c, i, p.style);
      if (p.style === 'spooky' && c.r(i, 15) < 0.3) { s.sprite(SPR.ghost, x, y - 18 + Math.floor(sin(c.f * 0.1 + i) * 2), { scale: 2, flip: dir < 0 }); continue; }
      person(s, x, y, { ...o, dir, ph: ph && p.speed > 0, child: c.r(i, 5) < 0.25, carry: c.r(i, 6) < 0.25 ? [2, 5, 14, 4][i % 4] : 0 });
      if (p.dogs && c.r(i, 7) < 0.2) {
        const dx = x + (dir > 0 ? -12 : 14), dc = c.r(i, 8) < 0.5 ? 8 : 15;
        s.rect(dx, y - 4, 6, 2, dc); s.rect(dir > 0 ? dx + 5 : dx - 1, y - 6, 2, 3, dc); s.pset(dir > 0 ? dx - 1 : dx + 6, y - 5, dc);
        s.pset(dx + (ph ? 0 : 1), y - 2, dc); s.pset(dx + (ph ? 5 : 4), y - 2, dc); s.pset(dx + (ph ? 0 : 1), y - 1, dc); s.pset(dx + (ph ? 5 : 4), y - 1, dc);
        s.line(dir > 0 ? dx + 6 : dx, y - 5, dir > 0 ? x : x + 7, y - 7, 12);
      }
    }
  });

fx('carolers', 'characters', 'A little choir bobbing to the beat, with musical notes floating up.',
  { x: N(40, 'left x'), y: N(182, 'feet y'), count: N(4, 'singers'), style: E('winter', ['winter', 'spooky', 'party', 'plain'], 'costume set'), notes: B(true, 'floating notes') },
  (s, p, c) => {
    for (let i = 0; i < p.count; i++) {
      const bob = c.kick > 0.55 && (i & 1) === (Math.floor(c.gf / 25) & 1) ? 1 : 0, x = p.x + i * 11, y = p.y - bob + (i & 1);
      person(s, x, y, { ...styled(c, i + 50, p.style), dir: i < p.count / 2 ? 1 : -1, ph: false, child: i === p.count - 1, sing: true, carry: 0 });
      s.rect(x + 2, y - 9 - (i === p.count - 1 ? 0 : 2), 4, 2, 1);
    }
    if (p.notes) for (let j = 0; j < 5; j++) {
      const ph = mod(c.f / 110 + j / 5, 1), nx = p.x + p.count * 5 + sin(ph * 9 + j * 2) * 12 + (j - 2) * 7, ny = p.y - 24 - ph * 46;
      if (ph < 0.92) s.text('♪', nx, ny, [1, 7, 13, 3, 10][j]);
    }
  });

fx('flyer', 'characters', 'Something magical crossing the sky: Santa\'s sleigh with reindeer, or a witch on a broom.',
  { sprite: E('sleigh', ['sleigh', 'witch'], 'what flies'), y: N(50, 'flight height'), amp: N(14, 'wave height'), period: N(9, 'seconds per pass'), dir: E('right', ['left', 'right'], 'direction'), scale: N(2, 'pixel scale'), reindeer: N(3, 'reindeer count (sleigh only)'), trail: B(true, 'sparkle trail') },
  (s, p, c) => {
    const sc = p.scale, sl = p.sprite === 'sleigh', n = sl ? p.reindeer : 0, total = (sl ? 18 : 16) * sc + n * 16 * sc;
    const x0 = -total - 20 + mod(c.f / (p.period * 50), 1) * (W + total + 60);
    const yAt = (x) => p.y + sin(x * 0.02 + c.f * 0.04) * p.amp, right = p.dir === 'right';
    const put = (rows, x, w, opts = {}) => { const X = right ? x : W - x - w; s.sprite(rows, X, yAt(x) + (opts.dy || 0), { scale: sc, flip: !right, tint: opts.tint }); };
    const pt = (x, y, col) => s.pset(right ? x : W - x, y, col);
    if (p.trail) for (let j = 0; j < 22; j++) {
      const sx = x0 - 3 - j * 5; if (rnd(j, c.f >> 2, c.seed) < 0.45) continue;
      const col = sl ? [1, 7, 7, 15, 12, 11][Math.min(5, j >> 2)] : [13, 5, 4, 4, 11, 11][Math.min(5, j >> 2)];
      pt(sx, yAt(sx) + 6 * sc + rnd(j, c.f >> 3) * 8 * sc - 2 * sc, col);
    }
    if (!sl) { put(SPR.witch, x0, 16 * sc); return; }
    for (let i = 0; i < n; i++) {
      const dx = x0 + 18 * sc + i * 16 * sc + 2 * sc;
      for (let q = 0; q < 16 * sc; q += 2) pt(dx - q + 2 * sc, yAt(dx - q) + 5 * sc, 12);
      put((Math.floor(c.f / 6) + i) & 1 ? SPR.reindeerA : SPR.reindeerB, dx, 14 * sc);
    }
    put(SPR.sleigh, x0, 18 * sc);
  });

fx('train', 'characters', 'A toy steam train chugging across, wagons loaded with presents.',
  { y: N(196, 'wheel base y'), speed: N(0.8, 'px/frame'), cars: N(3, 'number of wagons'), period: N(0, 'seconds between passes (0 = back-to-back)') },
  (s, p, c) => {
    const len = 22 + p.cars * 18, span = Math.max(W + len + 20, p.period * 50 * p.speed), x = Math.floor(mod(c.f * p.speed, span) - len) + len - 20, y = p.y;
    s.hline(0, W - 1, y + 1, 11);
    s.rect(x, y - 15, 8, 13, 5); s.rect(x + 2, y - 12, 4, 4, 7); s.rect(x - 1, y - 16, 10, 2, 11);
    s.rect(x + 8, y - 10, 11, 8, 2); s.rect(x + 14, y - 15, 3, 5, 11); s.rect(x + 13, y - 16, 5, 1, 7); s.rect(x + 19, y - 4, 2, 3, 7);
    [2, 9, 15].forEach((o) => { s.disc(x + o, y - 1, 2, 12); s.pset(x + o + ((c.f >> 2) & 1), y - 1, 0); });
    for (let j = 0; j < 5; j++) { const q = (c.f % 8) / 8; s.disc(x + 15 - (j + q) * 6, y - 19 - (j + q) * 3.5, 1 + (j + q) * 0.7, [1, 15, 15, 12, 11][j]); }
    for (let i = 0; i < p.cars; i++) {
      const cx = x - 18 * (i + 1);
      s.rect(cx, y - 8, 15, 6, [7, 14, 10, 13][i % 4]); s.hline(cx + 15, cx + 17, y - 4, 11);
      s.disc(cx + 3, y - 1, 2, 12); s.disc(cx + 11, y - 1, 2, 12);
      if (i % 2 === 0) s.sprite(SPR.gift, cx + 3, y - 16, { map: [{}, { 2: 5, 7: 2 }][(i >> 1) & 1] }); else fir(s, cx + 7, y - 8, 12, { f: c.f, id: i, lights: true });
    }
  });

fx('sprite', 'characters', 'One sprite from the library, optionally drifting and bobbing.',
  { sprite: S('gift', 'sprite name'), x: N(156, 'x'), y: N(96, 'y'), scale: N(2, 'pixel scale'), dx: N(0, 'px/frame horizontal drift (wraps)'), bob: N(0, 'bob height'), bobSpeed: N(0.1, 'bob speed'), flip: B(false, 'mirror') },
  (s, p, c) => s.sprite(spr(c, p.sprite), mod(p.x + c.f * p.dx + 40, W + 80) - 40, p.y + sin(c.f * p.bobSpeed) * p.bob, { scale: p.scale, flip: p.flip }));

// ───────────────────────── particles & demo effects ─────────────────────────
fx('particles', 'effects', 'Weather and confetti: snow, rain, confetti, leaves, embers — or any sprite / font glyph.',
  { shape: S('snow', 'snow | rain | confetti | leaves | embers | <sprite name> | <single glyph like ♥>'), count: N(120, 'particle count'), speed: N(1, 'fall speed'), wind: N(0.2, 'sideways drift px/frame'), sway: N(6, 'sideways wobble px'), colors: CS([1, 15, 12], 'colours (near→far for snow)'), dir: E('down', ['down', 'up'], 'direction'), y0: N(0, 'top'), y1: N(200, 'bottom'), scale: N(1, 'sprite scale') },
  (s, p, c) => {
    const n = p.colors.length, span = p.y1 - p.y0 + 20, sh = p.shape, glyph = [...sh].length === 1;
    for (let i = 0; i < p.count; i++) {
      const d = i % 3, sp = (0.3 + 0.35 * d + c.r(i, 1) * 0.3) * p.speed, yy = mod(c.r(i, 2) * span + c.f * sp, span);
      const y = Math.floor(p.dir === 'up' ? p.y1 + 10 - yy : p.y0 - 10 + yy);
      const x = Math.floor(mod(c.r(i, 3) * (W + 20) + c.f * p.wind * (d + 1) * 0.5 + sin(c.f * 0.03 + i) * p.sway * (d + 1) / 3, W + 20) - 10);
      if (y < p.y0 - 8 || y >= p.y1) continue;
      if (sh === 'snow') { const col = p.colors[(2 - d) % n]; if (d === 2) s.rect(x, y, 2, 2, col); else s.pset(x, y, col); }
      else if (sh === 'rain') s.line(x, y, x - p.wind * 3, y + 4 + d, p.colors[i % n]);
      else if (sh === 'confetti') { if ((Math.floor(c.f / 5) + i) & 1) s.rect(x, y, 3, 1, p.colors[i % n]); else s.rect(x, y, 2, 2, p.colors[i % n]); }
      else if (sh === 'leaves') { s.rect(x, y, 3, 2, p.colors[i % n]); s.pset(x + ((c.f >> 3) + i) % 3, y - 1, p.colors[i % n]); }
      else if (sh === 'embers') { if (rnd(i, c.f >> 2) > 0.3) s.pset(x, y, p.colors[i % n]); }
      else if (glyph) s.text(sh, x, y, p.colors[i % n], { scale: p.scale });
      else s.sprite(spr(c, sh), x, y, { scale: p.scale, flip: sh === 'bat' && ((c.f >> 3) + i) & 1 ? true : false });
    }
  });

fx('snow', 'effects', 'Falling snow — a shortcut for particles with shape "snow".',
  { count: N(140, 'flake count'), speed: N(1, 'fall speed'), wind: N(0.2, 'sideways drift px/frame'), colors: CS([1, 15, 12], 'colours near→far'), y0: N(0, 'top'), y1: N(200, 'bottom') },
  (s, p, c) => FX.particles.draw(s, { ...p, shape: 'snow', sway: 6, dir: 'down', scale: 1 }, c));

fx('fireworks', 'effects', 'Rockets that climb and burst into coloured sparks.',
  { period: N(35, 'frames between launches', 1, 1e4), colors: CS([2, 7, 13, 3, 10, 14, 1], 'burst colours'), y0: N(20, 'highest burst'), y1: N(100, 'lowest burst'), sparks: N(40, 'sparks per burst'), launchY: N(170, 'launch height') },
  (s, p, c) => {
    const rise = 28, life = 70;
    for (let k = Math.floor((c.f - rise - life) / p.period); k <= Math.floor(c.f / p.period); k++) {
      if (k < 0) continue;
      const age = c.f - k * p.period, bx = 30 + c.r(k, 1) * (W - 60), by = p.y0 + c.r(k, 2) * (p.y1 - p.y0), col = p.colors[Math.floor(c.r(k, 3) * p.colors.length)];
      if (age < rise) { const q = age / rise, y = p.launchY + (by - p.launchY) * (1 - (1 - q) * (1 - q)); s.rect(bx, y, 1, 4, 7); s.pset(bx, y + 5, 8); continue; }
      const a = age - rise; if (a >= life) continue;
      const q = a / life, drag = 1 - (1 - q) * (1 - q) * (1 - q), pc = q < 0.08 ? 1 : q < 0.6 ? col : q < 0.8 ? ((c.f + k) & 1 ? col : 11) : 11;
      for (let j = 0; j < p.sparks; j++) {
        const ang = (j / p.sparks) * TAU + c.r(k, 4), v = (0.45 + 0.55 * c.r(k * 64 + j, 5)) * (28 + 26 * c.r(k, 6));
        const x = bx + cos(ang) * v * drag, y = by + sin(ang) * v * drag + a * a * 0.004;
        if (q > 0.8 && rnd(j, c.f) < 0.5) continue;
        s.pset(x, y, pc); if (q < 0.35) s.pset(x + 1, y, pc);
      }
    }
  });

fx('spiralTree', 'effects', 'A rotating 3D spiral of lights in the shape of a tree.',
  { x: N(160, 'centre x'), y: N(30, 'top y'), h: N(140, 'height'), r: N(60, 'base radius'), turns: N(6, 'spiral turns'), count: N(130, 'lights per strand'), strands: N(2, 'number of strands'), speed: N(0.04, 'rotation speed'), colors: CS([2, 7, 13, 3, 10, 1], 'light colours'), star: B(true, 'star on top') },
  (s, p, c) => {
    const n = p.colors.length;
    for (let pass = 0; pass < 2; pass++) for (let st = 0; st < p.strands; st++) for (let j = 0; j < p.count; j++) {
      const tt = j / p.count, a = tt * p.turns * TAU * (st & 1 ? -1 : 1) + c.f * p.speed + (st * TAU) / p.strands, z = sin(a);
      if ((z > 0) !== (pass === 1)) continue;
      const x = p.x + cos(a) * tt * p.r, y = p.y + tt * p.h, col = p.colors[(j + st * 2 + Math.floor(c.f / 12)) % n];
      if (pass === 0) s.pset(x, y, z < -0.6 ? 11 : col);
      else if (rnd(j, c.f >> 2, st) < 0.06 + c.kick * 0.1) s.rect(x - 1, y - 1, 3, 3, 1); else s.rect(x, y, 2, 2, col);
    }
    if (p.star) s.sprite(SPR.star, p.x - 7, p.y - 14, { scale: 2, tint: (c.f >> 2) & 1 ? 7 : 1 });
  });

const cubeV = [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]];
const cubeE = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]];
const SHAPES = {
  cube: { v: cubeV, e: cubeE },
  gift: {
    v: [...cubeV, [0, -1, -1], [0, -1, 1], [-1, -1, 0], [1, -1, 0], [0, 1, 1], [0, 1, -1], [1, 1, 0], [-1, 1, 0], [0, -1, 0], [-0.7, -1.7, 0], [-1, -1.3, 0], [0.7, -1.7, 0], [1, -1.3, 0]],
    e: [...cubeE, [8, 9, 1], [10, 11, 1], [9, 12, 1], [8, 13, 1], [11, 14, 1], [10, 15, 1], [16, 17, 1], [17, 18, 1], [18, 16, 1], [16, 19, 1], [19, 20, 1], [20, 16, 1]],
  },
  pyramid: { v: [[0, -1.2, 0], [-1, 1, -1], [1, 1, -1], [1, 1, 1], [-1, 1, 1]], e: [[0, 1], [0, 2], [0, 3], [0, 4], [1, 2], [2, 3], [3, 4], [4, 1]] },
  octa: { v: [[0, -1.4, 0], [0, 1.4, 0], [-1, 0, -1], [1, 0, -1], [1, 0, 1], [-1, 0, 1]], e: [[0, 2], [0, 3], [0, 4], [0, 5], [1, 2], [1, 3], [1, 4], [1, 5], [2, 3], [3, 4], [4, 5], [5, 2]] },
  star: (() => {
    const v = [], e = [];
    for (let i = 0; i < 10; i++) { const r = i & 1 ? 0.55 : 1.4, a = (i / 10) * TAU - TAU / 4; v.push([Math.round(Math.cos(a) * r * 1000) / 1000, Math.round(Math.sin(a) * r * 1000) / 1000, 0]); e.push([i, (i + 1) % 10], [i, 10, 1], [i, 11, 1]); }
    v.push([0, 0, 0.5], [0, 0, -0.5]); return { v, e };
  })(),
};
fx('wire3d', 'effects', 'A spinning 3D wireframe object.',
  { shape: E('cube', Object.keys(SHAPES), 'object'), x: N(160, 'centre x'), y: N(100, 'centre y'), size: N(45, 'size'), color: C(1, 'main line colour'), color2: C(2, 'accent colour (ribbons, inner lines)'), back: C(11, 'colour of far-side lines'), speed: N(1, 'spin speed') },
  (s, p, c) => {
    const sh = SHAPES[p.shape], a = c.f * 0.031 * p.speed, b = c.f * 0.019 * p.speed, ca = cos(a), sa = sin(a), cb = cos(b), sb = sin(b);
    const pts = sh.v.map(([x, y, z]) => { const x1 = x * ca + z * sa, z1 = -x * sa + z * ca, y1 = y * cb - z1 * sb, z2 = y * sb + z1 * cb, k = (p.size * 3.2) / (3.2 + z2); return [p.x + x1 * k, p.y + y1 * k, z2]; });
    for (let pass = 0; pass < 2; pass++) for (const [i, j, acc] of sh.e) {
      const back = pts[i][2] + pts[j][2] > 0.4; if (back !== (pass === 0)) continue;
      s.line(pts[i][0], pts[i][1], pts[j][0], pts[j][1], back ? p.back : acc ? p.color2 : p.color);
    }
  });

fx('bobs', 'effects', 'A snake of sprites weaving along a Lissajous curve.',
  { sprites: A(['gift', 'bell', 'star'], 'list of sprite names, cycled', strList), count: N(8, 'number of bobs'), x: N(156, 'centre x'), y: N(92, 'centre y'), ax: N(120, 'horizontal reach'), ay: N(60, 'vertical reach'), sx: N(0.031, 'x speed'), sy: N(0.043, 'y speed'), gap: N(0.3, 'spacing between bobs'), scale: N(2, 'sprite scale') },
  (s, p, c) => {
    const list = Array.isArray(p.sprites) ? p.sprites : [p.sprites];
    for (let i = p.count - 1; i >= 0; i--) s.sprite(spr(c, list[i % list.length]), p.x - 4 * p.scale + sin(c.f * p.sx + i * p.gap) * p.ax, p.y - 4 * p.scale + sin(c.f * p.sy + i * p.gap * 1.37) * p.ay, { scale: p.scale });
  });

fx('equalizer', 'effects', 'VU bars driven by the music voices.',
  { x: N(96, 'left'), y: N(190, 'bottom'), bars: N(16, 'bar count'), barW: N(6, 'bar width'), gap: N(2, 'gap'), h: N(40, 'max height'), colors: CS([5, 5, 13, 13, 7, 7, 8, 2], 'colours bottom→top') },
  (s, p, c) => {
    const n = p.colors.length, seg = Math.floor(p.h / 4);
    for (let b = 0; b < p.bars; b++) {
      const lv = clamp(c.lv[(b * 5) % 4] * (0.55 + 0.45 * rnd(b, c.gf >> 2)) + c.lv[3] * 0.25 * rnd(b, 3), 0, 1), k = Math.floor(lv * seg);
      for (let j = 0; j < k; j++) s.rect(p.x + b * (p.barW + p.gap), p.y - j * 4 - 3, p.barW, 3, p.colors[Math.min(n - 1, Math.floor((j / seg) * n))]);
    }
  });

// ───────────────────────── text ─────────────────────────
fx('scroller', 'text', 'The scrolltext. Optional sine wave (DYCP-style), raster-coloured font and backing band.',
  { text: S('HELLO WORLD', 'the message'), y: N(184, 'top y'), speed: N(2, 'px/frame'), scale: N(1, 'font scale'), color: C(1, 'text colour'), ramp: CS(null, 'per-scanline colour ramp (overrides color)'), cycle: N(0, 'ramp cycling speed'), wave: N(0, 'sine wave height'), waveLen: N(60, 'sine wavelength px'), waveSpeed: N(0.1, 'sine speed'), bg: C(-1, 'backing band colour, none for transparent') },
  (s, p, c) => {
    const cw = 8 * p.scale, chars = [...p.text], total = chars.length * cw + W, off = mod(c.f * p.speed, total);
    if (p.bg >= 0) s.rect(0, p.y - 2 - p.wave, W, 8 * p.scale + 3 + p.wave * 2, p.bg);
    const i0 = Math.max(0, Math.floor((off - W) / cw) - 1);
    for (let i = i0; i < chars.length; i++) {
      const x = Math.floor(W - off + i * cw); if (x > W) break; if (x < -cw) continue;
      const yy = p.y + (p.wave ? sin((x / p.waveLen) * TAU + c.f * p.waveSpeed) * p.wave : 0);
      s.text(chars[i], x, yy, p.color, { scale: p.scale, ramp: p.ramp, rampShift: p.cycle ? Math.floor(c.f * p.cycle) + i : 0 });
    }
  });

fx('text', 'text', 'Static or animated text / logo: big scale, raster colours, swing, beat bounce, typewriter.',
  { text: A('HELLO', 'string, or list of lines', strOrList), x: A('center', '"center" or left x', xPos), y: N(90, 'top y'), scale: N(1, 'font scale'), color: C(1, 'colour'), ramp: CS(null, 'per-scanline colour ramp'), cycle: N(0, 'ramp cycling speed'), shadow: C(-1, 'drop shadow colour'), swing: N(0, 'horizontal sine swing px'), bounce: N(0, 'px jump on each beat'), wobble: N(0, 'per-letter sine wobble px'), type: N(0, 'typewriter speed chars/sec (0 = off)'), blink: N(0, 'blink period in frames (0 = off)'), lineGap: N(3, 'px between lines') },
  (s, p, c) => {
    if (p.blink && Math.floor(c.f / p.blink) & 1) return;
    const lines = Array.isArray(p.text) ? p.text.map(String) : String(p.text).split('\n');
    let budget = p.type ? Math.floor(c.t * p.type) : 1e9;
    lines.forEach((ln, li) => {
      const chars = [...ln], w = chars.length * 8 * p.scale;
      const x0 = (p.x === 'center' ? (W - w) / 2 : +p.x || 0) + sin(c.f * 0.05 + li) * p.swing, y0 = p.y + li * (8 * p.scale + p.lineGap) - Math.floor(p.bounce * c.kick);
      chars.forEach((ch, i) => {
        if (budget-- <= 0) return;
        const x = x0 + i * 8 * p.scale, y = y0 + (p.wobble ? sin(c.f * 0.12 + i * 0.6) * p.wobble : 0);
        if (p.shadow >= 0) s.text(ch, x + p.scale, y + p.scale, p.shadow, { scale: p.scale });
        s.text(ch, x, y, p.color, { scale: p.scale, ramp: p.ramp, rampShift: p.cycle ? Math.floor(c.f * p.cycle) + i : 0 });
      });
    });
  });

fx('bootScreen', 'text', 'A fake 8-bit home computer boot/LOAD screen. Lines starting with ">" are typed by a ghost hand.',
  { lines: A(['', '    **** RETRO 64 DEMO SYSTEM V2 ****', '', ' 64K RAM SYSTEM  38911 BYTES OF CHEER', '', 'READY.', '>LOAD"DEMO",8,1', '', 'SEARCHING FOR DEMO', 'LOADING', 'READY.', '>RUN'], 'screen lines', strList), cps: N(12, 'typing speed chars/sec'), bg: C(6, 'background'), color: C(14, 'text colour') },
  (s, p, c) => {
    s.clear(p.bg);
    let t = 0.4, row = 0, cx = 0, cy = 0;
    for (const raw of p.lines) {
      const typed = String(raw).startsWith('>'), txt = typed ? String(raw).slice(1) : String(raw), n = [...txt].length;
      if (c.t < t) break;
      const shown = typed ? Math.min(n, Math.floor((c.t - t) * p.cps)) : n;
      s.text([...txt].slice(0, shown).join(''), 0, row * 8, p.color);
      if (typed && shown < n) { cx = shown; cy = row; row = -1; break; }
      t += typed ? n / p.cps + 0.5 : 0.12; row++; cx = 0; cy = row;
    }
    if ((c.f >> 4) & 1) s.rect(cx * 8, cy * 8, 8, 8, p.color);
  });
