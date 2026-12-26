#!/usr/bin/env node
// c64demo — the C64 demo maker CLI. Zero dependencies; needs Node 18+.
// Every command is deterministic and non-interactive, so it works the same for humans,
// shell scripts and AI agents. Errors are printed one per line with a JSON path.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { BW, BH, FPS, Screen, toRGBA, COLOR_NAMES, RAMPS } from '../engine/core.js';
import { FX } from '../engine/effects.js';
import { SPR } from '../engine/sprites.js';
import { SONGS } from '../engine/songs.js';
import { compileSong } from '../engine/music.js';
import { validate } from '../engine/spec.js';
import { Demo } from '../engine/demo.js';
import { makeDemo, THEMES } from '../engine/templates.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HELP = `c64demo — make retro C64-style demos (deterministic, no AI required)

USAGE
  c64demo new <holiday> [--title T] [--message M] [--greetings "A,B,C"] [--author A]
                        [--seed N] [--out demos/name.json]     generate a complete demo
  c64demo holidays                       list holiday templates
  c64demo validate <demo.json> [--json]  check a demo; exit 1 on errors
  c64demo info <demo.json>               scene timeline, durations, music
  c64demo render <demo.json> [--at SEC | --frame N | --scene NAME[+SEC]] [--scale 2] [--out out/frame.png]
  c64demo contact <demo.json> [--per 3] [--cols 4] [--out out/contact.png]
                                         one PNG with frames from every scene (great for reviewing)
  c64demo hash <demo.json>               determinism fingerprint of the whole demo
  c64demo golden                         re-record test/golden.json after an intended visual change
  c64demo effects [NAME] [--md]          effect catalogue with every parameter
  c64demo songs                          built-in song book
  c64demo colors                         colour names, indexes and ramps
  c64demo sprites                        sprite names
  c64demo serve [--port 6464]            local web server (player + studio)
  c64demo export <demo.json> --out DIR   standalone static site for one demo (GitHub Pages ready)

A demo is one JSON file: scenes → layers of effects. See README.md and docs/.`;

function parseArgs(argv) {
  const pos = [], flags = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--') && a.length > 2) { // --flag, --key value, --key=value; a value may itself start with "--"
      const eq = a.indexOf('='), k = eq < 0 ? a.slice(2) : a.slice(2, eq);
      if (eq >= 0) flags[k] = a.slice(eq + 1); else if (BOOL_FLAGS.has(k) || i + 1 >= argv.length) flags[k] = true; else flags[k] = argv[++i];
    } else pos.push(a);
  }
  return { pos, flags };
}
const die = (msg) => { console.error(msg); process.exit(1); };
const BOOL_FLAGS = new Set(['json', 'md', 'force', 'params', 'help']);
const int = (v, name, min, max = 1e9) => { const n = Number(v); if (v === true || !Number.isInteger(n) || n < min || n > max) die(`error: --${name} must be a whole number from ${min} to ${max}`); return n; };
const num = (v, name) => { const n = Number(v); if (v === true || !Number.isFinite(n)) die(`error: --${name} must be a number`); return n; };
function loadSpec(file) {
  if (!file) die('error: missing <demo.json>\n\n' + HELP);
  let txt; try { txt = fs.readFileSync(file, 'utf8'); } catch { die(`error: cannot read ${file}`); }
  try { return JSON.parse(txt); } catch (e) { die(`error: ${file} is not valid JSON: ${e.message}`); }
}
function loadDemo(file) {
  const spec = loadSpec(file), v = validate(spec);
  v.warnings.forEach((w) => console.error('warning: ' + w));
  if (v.errors.length) die(v.errors.map((e) => 'error: ' + e).join('\n') + `\n${v.errors.length} error(s) in ${file}`);
  return new Demo(spec);
}
function writeOut(file, data) { fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true }); fs.writeFileSync(file, data); }

// ── minimal PNG encoder ──
const CRC = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
function crc32(buf) { let c = 0xffffffff; for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
function png(rgba, w, h) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) Buffer.from(rgba.buffer, rgba.byteOffset + y * w * 4, w * 4).copy(raw, y * (w * 4 + 1) + 1);
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td)); return Buffer.concat([len, td, crc]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
function scaleUp(src, w, h, k) {
  if (k === 1) return src; const out = new Uint8Array(w * k * h * k * 4), s32 = new Uint32Array(src.buffer, src.byteOffset, w * h), o32 = new Uint32Array(out.buffer);
  for (let y = 0; y < h * k; y++) for (let x = 0; x < w * k; x++) o32[y * w * k + x] = s32[Math.floor(y / k) * w + Math.floor(x / k)];
  return out;
}
function frameRGBA(demo, frame, label) {
  const s = new Screen(); demo.render(s, frame);
  if (label) { s.rect(0, 0, label.length * 8 + 2, 9, 0); s.text(label, 1, 1, 1); }
  return toRGBA(s, new Uint8Array(BW * BH * 4));
}
const fmtT = (sec) => `${Math.floor(sec / 60)}:${(sec % 60).toFixed(1).padStart(4, '0')}`;

const cmds = {
  new({ pos, flags }) {
    const holiday = pos[0]; if (!holiday) die('error: which holiday?  ' + Object.keys(THEMES).join(' | '));
    let spec; try { spec = makeDemo(holiday, { title: flags.title, message: flags.message, author: flags.author, subtitle: flags.subtitle, seed: flags.seed !== undefined ? int(flags.seed, 'seed', -2147483648, 2147483647) : undefined, greetings: typeof flags.greetings === 'string' ? flags.greetings.split(',').map((s) => s.trim()).filter(Boolean) : undefined }); } catch (e) { die('error: ' + e.message); }
    const out = flags.out || `demos/${holiday}.json`;
    if (fs.existsSync(out) && !flags.force) die(`error: ${out} exists (use --force to overwrite, or --out another.json)`);
    writeOut(out, JSON.stringify(spec, null, 2) + '\n');
    const d = new Demo(spec);
    console.log(`wrote ${out}  (${d.scenes.length} scenes, ${fmtT(d.seconds)}, seed ${spec.seed})`);
    console.log(`next:  c64demo contact ${out}    # look at it\n       c64demo serve               # play it: http://localhost:6464/?demo=${out}`);
  },
  holidays() { for (const k in THEMES) console.log(k.padEnd(11) + THEMES[k].about); },
  validate({ pos, flags }) {
    const v = validate(loadSpec(pos[0]));
    if (flags.json) console.log(JSON.stringify({ ok: !v.errors.length, ...v }, null, 2));
    else { v.warnings.forEach((w) => console.log('warning: ' + w)); v.errors.forEach((e) => console.log('error: ' + e)); console.log(v.errors.length ? `${v.errors.length} error(s)` : `ok${v.warnings.length ? ` (${v.warnings.length} warning(s))` : ''}`); }
    process.exit(v.errors.length ? 1 : 0);
  },
  info({ pos }) {
    const d = loadDemo(pos[0]);
    console.log(`"${d.title}"  seed ${d.seed}  ${fmtT(d.seconds)} (${d.frames} frames @ ${FPS}fps)  music ${fmtT(d.music.dur)}`);
    if (Math.abs(d.music.dur - d.seconds) > 0.05 && d.music.events.length) console.log(`note: music (${d.music.dur.toFixed(1)}s) and scenes (${d.seconds.toFixed(1)}s) differ in length; both loop independently`);
    console.log('\nSCENES');
    for (const sc of d.scenes) console.log(`  ${String(sc.index).padStart(2)}  ${fmtT(sc.start / FPS)}  ${sc.seconds.toFixed(1).padStart(6)}s  ${sc.name.padEnd(14)} ${sc.layers.map((l) => l.def.name).join(' ')}`);
    console.log('\nMUSIC'); for (const s of d.music.segs) console.log(`  ${fmtT(s.t0)}  ${(s.t1 - s.t0).toFixed(1).padStart(6)}s  ${s.title}${s.id ? `  [song:${s.id}]` : ''}`);
  },
  render({ pos, flags }) {
    const d = loadDemo(pos[0]); let frame = 0;
    if (flags.frame !== undefined) frame = int(flags.frame, 'frame', 0);
    else if (flags.at !== undefined) frame = Math.round(num(flags.at, 'at') * FPS);
    else if (flags.scene !== undefined) { const [n, off] = String(flags.scene).split('+'); const sc = d.scene(n) || d.scenes[parseInt(n, 10)]; if (!sc) die(`error: no scene "${n}". Scenes: ${d.scenes.map((s) => s.name).join(', ')}`); frame = sc.start + Math.round(num(off ?? sc.seconds / 2, 'scene NAME+SECONDS') * FPS); }
    const k = int(flags.scale ?? 2, 'scale', 1, 16), out = flags.out || 'out/frame.png';
    writeOut(out, png(scaleUp(frameRGBA(d, frame), BW, BH, k), BW * k, BH * k));
    console.log(`wrote ${out}  frame ${frame} (${fmtT(frame / FPS)}, scene "${d.sceneAt(frame).name}")`);
  },
  contact({ pos, flags }) {
    const d = loadDemo(pos[0]), per = int(flags.per ?? 3, 'per', 1, 50), cols = int(flags.cols ?? 4, 'cols', 1, 20), shots = [];
    const only = flags.scene ? String(flags.scene).split(',') : null;
    for (const sc of d.scenes) { if (only && !only.includes(sc.name)) continue; for (let i = 0; i < per; i++) { const f = sc.start + Math.floor((sc.len * (i + 0.5)) / per); shots.push([f, `${sc.name} ${fmtT(f / FPS)}`]); } }
    if (!shots.length) die(`error: no scenes match --scene ${flags.scene}. Scenes: ${d.scenes.map((s) => s.name).join(', ')}`);
    const rows = Math.ceil(shots.length / cols), sheet = new Uint8Array(BW * cols * BH * rows * 4), s32 = new Uint32Array(sheet.buffer);
    shots.forEach(([f, label], i) => { const t = new Uint32Array(frameRGBA(d, f, label).buffer), ox = (i % cols) * BW, oy = Math.floor(i / cols) * BH; for (let y = 0; y < BH; y++) s32.set(t.subarray(y * BW, (y + 1) * BW), (oy + y) * BW * cols + ox); });
    const out = flags.out || 'out/contact.png'; writeOut(out, png(sheet, BW * cols, BH * rows));
    console.log(`wrote ${out}  (${shots.length} frames, ${cols}x${rows})`);
  },
  hash({ pos }) { console.log(demoHash(loadDemo(pos[0]))); },
  golden() {
    const g = {}; for (const f of fs.readdirSync(path.join(ROOT, 'demos')).filter((f) => f.endsWith('.json')).sort()) g[f] = demoHash(loadDemo(path.join(ROOT, 'demos', f)));
    fs.writeFileSync(path.join(ROOT, 'test', 'golden.json'), JSON.stringify(g, null, 2) + '\n'); console.log(g);
  },
  effects({ pos, flags }) {
    if (flags.md) { console.log(effectsMarkdown()); return; }
    const list = pos[0] ? [FX[pos[0]] || die(`error: no effect "${pos[0]}". Effects: ${Object.keys(FX).join(', ')}`)] : Object.values(FX);
    for (const e of list) {
      console.log(`${e.name}  [${e.group}]  ${e.doc}`);
      if (pos[0] || flags.params) for (const k in e.params) { const p = e.params[k]; console.log(`    ${k.padEnd(10)} ${p.t.padEnd(6)} = ${JSON.stringify(p.d).padEnd(14)} ${p.doc || ''}${p.opts ? `  (${p.opts.join(' | ')})` : ''}`); }
    }
    if (!pos[0] && !flags.params) console.log('\nc64demo effects <name>   for parameters.   Every layer also accepts: from, to (seconds in scene), seed.');
  },
  songs() { for (const k in SONGS) { const c = compileSong(SONGS[k]); console.log(`${k.padEnd(20)} ${c.dur.toFixed(1).padStart(5)}s  ${SONGS[k].bpm}bpm  ${SONGS[k].title}`); } },
  colors() {
    const names = []; for (const k in COLOR_NAMES) if (!/gray|pink/.test(k)) names[COLOR_NAMES[k]] = k;
    names.forEach((n, i) => console.log(`${String(i).padStart(2)}  ${n}`));
    console.log('\nRAMPS'); for (const k in RAMPS) console.log(`${k.padEnd(9)} ${JSON.stringify(RAMPS[k])}`);
  },
  sprites() { console.log(Object.keys(SPR).join('\n')); },
  serve({ flags }) {
    const port = int(flags.port ?? 6464, 'port', 1, 65535), types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' };
    http.createServer((req, res) => {
      let p; try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400).end('bad request'); return; }
      // No NUL bytes, no dotfiles (.git, .github, .env), nothing outside the project root.
      if (p.includes('\0') || p.split(/[\\/]/).some((seg) => seg.startsWith('.'))) { res.writeHead(403).end('forbidden'); return; }
      if (p.endsWith('/')) p += 'index.html';
      const file = path.join(ROOT, path.normalize(p));
      if (!file.startsWith(ROOT + path.sep)) { res.writeHead(403).end('forbidden'); return; }
      fs.readFile(file, (err, data) => { if (err) { res.writeHead(404).end('not found'); return; } res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' }).end(data); });
    }).listen(port, '127.0.0.1', () => console.log(`player  http://localhost:${port}/\nstudio  http://localhost:${port}/studio.html\n(ctrl-c to stop)`));
  },
  export({ pos, flags }) {
    const d = loadDemo(pos[0]), out = flags.out; if (!out || out === true) die('error: --out DIR is required');
    fs.mkdirSync(path.join(out, 'engine'), { recursive: true });
    for (const f of fs.readdirSync(path.join(ROOT, 'engine'))) fs.copyFileSync(path.join(ROOT, 'engine', f), path.join(out, 'engine', f));
    fs.writeFileSync(path.join(out, 'demo.json'), JSON.stringify(d.spec, null, 2) + '\n');
    fs.writeFileSync(path.join(out, 'index.html'), fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').replace("'demos/xmas.json'", "'demo.json'").replace(/<nav[\s\S]*?<\/nav>/, '')
      .replace(/^<meta (property="og:|name="twitter:)[^\n]*\n/gm, '').replace(/^<link rel="manifest"[^\n]*\n/m, '')); // those point at the original site
    fs.mkdirSync(path.join(out, 'docs'), { recursive: true }); fs.copyFileSync(path.join(ROOT, 'docs', 'icon.png'), path.join(out, 'docs', 'icon.png'));
    fs.writeFileSync(path.join(out, '.nojekyll'), '');
    console.log(`exported "${d.title}" to ${out}/  — any static host works (GitHub Pages: push this folder)`);
  },
};

export function demoHash(d) {
  const h = crypto.createHash('sha256'), s = new Screen(), step = Math.max(1, Math.floor(d.frames / 240));
  for (let f = 0; f < d.frames; f += step) { d.render(s, f); h.update(s.px); h.update(s.border); }
  return h.digest('hex').slice(0, 16);
}
export function effectsMarkdown() {
  let md = '# Effect reference\n\n_Generated by `c64demo effects --md` — do not edit by hand._\n\nEvery layer is `{ "fx": "<name>", ...params }`. All layers also accept:\n\n| key | meaning |\n|---|---|\n| `from` / `to` | seconds inside the scene during which the layer is shown |\n| `seed` | integer; change it to get a different random arrangement for this layer |\n\nColours are an index `0-15` or a name (`black white red cyan purple green blue yellow orange brown lightred darkgrey grey lightgreen lightblue lightgrey`); `"none"` = transparent where allowed. Colour lists can also be a ramp name: ' + Object.keys(RAMPS).map((r) => '`' + r + '`').join(' ') + '.\n';
  const groups = {}; for (const e of Object.values(FX)) (groups[e.group] ||= []).push(e);
  for (const g in groups) { md += `\n## ${g}\n`; for (const e of groups[g]) { md += `\n### \`${e.name}\`\n\n${e.doc}\n\n| param | type | default | |\n|---|---|---|---|\n`; for (const k in e.params) { const p = e.params[k]; md += `| \`${k}\` | ${p.t}${p.opts ? ': ' + p.opts.join(' \\| ') : ''} | \`${JSON.stringify(p.d)}\` | ${(p.doc || '').replace(/\|/g, '\\|')} |\n`; } } }
  return md;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [cmd, ...rest] = process.argv.slice(2);
  if (!cmd || cmd === 'help' || cmd === '--help' || cmd === '-h') console.log(HELP);
  else if (!cmds[cmd]) die(`error: unknown command "${cmd}"\n\n${HELP}`);
  else cmds[cmd](parseArgs(rest));
}
