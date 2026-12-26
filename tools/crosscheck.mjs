#!/usr/bin/env node
// crosscheck — is rendering really the same on every JS engine?
//
// Renders sampled frames of every shipped demo under Node (V8) and under JavaScriptCore
// (Safari's engine, shipped with macOS as the `jsc` shell) and compares per-frame pixel
// fingerprints. Both engines run the *same* generated module, which imports the real engine
// files and has the demo specs embedded (jsc has no fs). Exit 1 on any difference, exit 0 with
// "skipped" when jsc is not installed.
//
//   node tools/crosscheck.mjs [--frames 240] [--jsc /path/to/jsc] [demos/a.json ...]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const JSC_PATHS = [
  process.env.JSC,
  '/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc',
  '/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc',
  '/usr/bin/jsc',
  '/usr/local/bin/jsc',
];

const args = process.argv.slice(2), files = [];
let per = 240, jsc = null;
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--frames') per = Math.max(1, parseInt(args[++i], 10) || 240);
  else if (args[i] === '--jsc') jsc = args[++i];
  else files.push(args[i]);
}
jsc ||= JSC_PATHS.find((p) => p && fs.existsSync(p));
if (!jsc || !fs.existsSync(jsc)) { console.log('crosscheck skipped: jsc not found (set JSC=/path/to/jsc or pass --jsc)'); process.exit(0); }

const demoFiles = files.length ? files : fs.readdirSync(path.join(ROOT, 'demos')).filter((f) => f.endsWith('.json')).sort().map((f) => path.join('demos', f));
const specs = {};
for (const f of demoFiles) specs[path.basename(f)] = JSON.parse(fs.readFileSync(path.resolve(ROOT, f), 'utf8'));
// Plus one synthetic demo with every effect at its defaults, so effects no shipped demo uses are covered too.
if (!files.length) {
  const { FX } = await import('../engine/effects.js');
  specs['(every effect)'] = { seed: 64, scenes: Object.keys(FX).map((fx) => ({ name: fx, duration: 2, fadeIn: 0, fadeOut: 0, layers: [{ fx }] })) };
}

// The probe runs unchanged in both engines. It prints one line per fact:
//   table <hash>                 the quantised sine table, sampled through sin()
//   music <demo> <hash>          the per-frame music levels and beat phase that drive visuals
//   frame <demo> <n> <scene> <hash>   pixels + border of one frame (names have their spaces replaced)
// Fingerprints are two independent 32-bit FNV-1a passes (integer-only, so engine-exact).
const eng = (f) => JSON.stringify(pathToFileURL(path.join(ROOT, 'engine', f)).href);
const probe = `import { Screen, sin } from ${eng('core.js')};
import { Demo } from ${eng('demo.js')};
const out = typeof print === 'function' ? print : console.log;
const SPECS = ${JSON.stringify(specs)};
const hex = (n) => (n >>> 0).toString(16).padStart(8, '0');
function fp(arrays) {
  let a = 0x811c9dc5, b = 0x9747b28c;
  for (const u of arrays) for (let i = 0; i < u.length; i++) { a = Math.imul(a ^ u[i], 16777619); b = Math.imul(b ^ u[i] ^ (i & 255), 0x01000193) + 0x9e3779b9 | 0; }
  return hex(a) + hex(b);
}
const bytes = (f) => new Uint8Array(new Float64Array(f).buffer);
{ const v = []; for (let i = -8192; i < 8192; i++) v.push(sin(i * 0.0007669903939428206), sin(i * 0.37)); out('table ' + fp([bytes(v)])); }
for (const name in SPECS) {
  const d = new Demo(SPECS[name]), s = new Screen(), m = d.music, step = Math.max(1, Math.floor(d.frames / ${per}));
  const tag = name.replace(/ /g, '_');
  out('music ' + tag + ' ' + fp([bytes(m.beat || []), ...(m.lv || []).map(bytes)]));
  for (let f = 0; f < d.frames; f += step) { const sc = d.render(s, f); out('frame ' + tag + ' ' + f + ' ' + sc.name.replace(/ /g, '_') + ' ' + fp([s.px, s.border])); }
}
`;

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'c64-crosscheck-'));
const probeFile = path.join(dir, 'probe.mjs');
fs.writeFileSync(probeFile, probe);
function run(label, cmd, argv) {
  const r = spawnSync(cmd, argv, { encoding: 'utf8', maxBuffer: 1 << 28 });
  if (r.error || r.status !== 0) { console.error(`crosscheck: ${label} failed to run the probe (${r.error?.message || 'exit ' + r.status})\n${r.stderr || r.stdout || ''}`); fs.rmSync(dir, { recursive: true, force: true }); process.exit(2); }
  return r.stdout.split('\n').filter(Boolean);
}
const a = run('node', process.execPath, [probeFile]);
const b = run('jsc', jsc, ['-m', probeFile]);
fs.rmSync(dir, { recursive: true, force: true });

const key = (l) => l.slice(0, l.lastIndexOf(' ')), val = (l) => l.slice(l.lastIndexOf(' ') + 1);
const diffs = [];
if (a.length !== b.length) diffs.push(`line count differs: node ${a.length}, jsc ${b.length}`);
for (let i = 0; i < Math.min(a.length, b.length); i++) {
  if (a[i] === b[i]) continue;
  diffs.push(key(a[i]) === key(b[i]) ? `${key(a[i])}: node ${val(a[i])}  jsc ${val(b[i])}` : `line ${i + 1}: node "${a[i]}"  jsc "${b[i]}"`);
}
const frames = a.filter((l) => l.startsWith('frame ')).length;
const what = `${Object.keys(specs).length} demos, ${frames} frames, node ${process.version} (V8 ${process.versions.v8}) vs ${jsc}`;
if (!frames) { console.error('crosscheck: the probe rendered no frames'); process.exit(2); }
if (diffs.length) {
  console.error(`crosscheck FAILED: ${diffs.length} difference(s) — ${what}`);
  for (const d of diffs.slice(0, 40)) console.error('  ' + d);
  if (diffs.length > 40) console.error(`  ... and ${diffs.length - 40} more`);
  console.error('A "table" or "music" line differing means the inputs to rendering differ (core.js sine table / music.js levels);\nonly "frame" lines differing points at an effect in the named scene.');
  process.exit(1);
}
console.log(`crosscheck ok: identical fingerprints — ${what}`);
