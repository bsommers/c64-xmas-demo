// Robustness: anything that passes validate() must render, quickly, without throwing —
// and nothing a demo does may leak into the next demo rendered in the same process.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Worker } from 'node:worker_threads';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Screen } from '../engine/core.js';
import { Demo } from '../engine/demo.js';
import { FX } from '../engine/effects.js';
import { validate } from '../engine/spec.js';

const here = (f) => fileURLToPath(new URL(f, import.meta.url));
const one = (layer, extra = {}) => ({ ...extra, scenes: [{ duration: 2, layers: [layer] }] });
const CLI = here('../tools/c64demo.mjs');

test('every numeric parameter renders at its minimum, maximum and near zero', async () => {
  const specs = [];
  for (const [name, def] of Object.entries(FX)) for (const [k, pd] of Object.entries(def.params)) if (pd.t === 'num')
    for (const v of new Set([pd.min, pd.max, 0, 0.001, -1])) if (v >= pd.min && v <= pd.max) specs.push(one({ fx: name, [k]: v }));
  const chunks = Array.from({ length: 8 }, (_, i) => specs.filter((_, j) => j % 8 === i));
  const results = await Promise.all(chunks.map((part) => new Promise((resolve) => {
    const w = new Worker(here('./fuzz-worker.mjs'), { workerData: { specs: part } }); let done = 0; const errors = [];
    const timer = setTimeout(() => { w.terminate(); resolve({ errors, hung: part[done] }); }, 60000);
    w.on('message', (m) => { if (m.done) done++; else if (m.error) { done++; errors.push(m.error); } else { clearTimeout(timer); w.terminate(); resolve({ errors }); } });
    w.on('error', (e) => { clearTimeout(timer); resolve({ errors: [...errors, String(e)] }); });
  })));
  for (const r of results) { assert.deepEqual(r.errors, []); assert.equal(r.hung && JSON.stringify(r.hung.scenes[0].layers[0]), undefined, 'render hung'); }
  assert.ok(specs.length > 500);
});

test('specs that used to crash or hang are rejected by validate (which never throws)', () => {
  const bad = [
    one({ fx: 'plasma', cell: 0 }), one({ fx: 'fireworks', period: 0 }), one({ fx: 'stars', count: 1e10 }),
    one({ fx: 'sky', colors: null }), one({ fx: 'bootScreen', lines: 5 }), one({ fx: ['snow'] }), one({ fx: 'constructor' }),
    one({ fx: 'fill', color: 'none' }), one({ fx: 'fill', color: 'constructor' }), one({ fx: 'sky', colors: 'constructor' }),
    one({ fx: 'text', text: 5 }), one({ fx: 'text', x: {} }), one({ fx: 'bobs', sprites: 'gift' }),
    one({ fx: 'snow' }, { sprites: { star: null } }), one({ fx: 'snow' }, { music: { volume: 'loud' } }),
    one({ fx: 'snow' }, { music: { playlist: [{ rest: -5 }] } }), one({ fx: 'snow' }, { music: { playlist: [{ rest: 1e9 }] } }),
    one({ fx: 'snow' }, { music: { playlist: [{ id: 'x', bpm: 120, step: -1, melody: 'C4 D4', chords: 'C' }] } }),
    one({ fx: 'snow' }, { music: { playlist: [{ id: 'x', bpm: 120, step: 'abc', melody: 'C4', chords: 'C' }] } }),
    one({ fx: 'snow' }, { music: { playlist: [{ id: 'x', bpm: 120, melody: 'C4:1e9', chords: 'C' }] } }),
    one({ fx: 'snow' }, { music: { playlist: ['constructor'] } }),
    { scenes: [{ duration: 'song:constructor', layers: [] }] }, { scenes: [{ duration: 0.001, layers: [] }] },
    { scenes: [{ name: 5, duration: 2, layers: [] }] }, { scenes: [{ duration: 1e9, layers: [] }] },
  ];
  for (const spec of bad) assert.ok(validate(spec).errors.length > 0, 'should be rejected: ' + JSON.stringify(spec));
  for (const ok of [one({ fx: 'window', curtain: 'none' }), one({ fx: 'scroller', bg: 'none' }), one({ fx: 'text', ramp: null }), one({ fx: 'text', text: ['A', 'B'], x: 12 })])
    assert.deepEqual(validate(ok).errors, [], JSON.stringify(ok));
});

test('a demo with its own sprites does not change how other demos render', () => {
  const xmas = JSON.parse(fs.readFileSync(here('../demos/xmas.json'), 'utf8')), s = new Screen();
  const shot = () => { const d = new Demo(xmas), out = []; for (const f of [400, 3000, 9000]) { d.render(s, f); out.push(Buffer.from(s.px).toString('base64')); } return out; };
  const before = shot();
  const mine = new Demo(one({ fx: 'sprite', sprite: 'gift' }, { sprites: { gift: ['11', '11'], star: ['7'] } }));
  mine.render(s, 0);
  assert.deepEqual(shot(), before);
  const builtin = new Demo(one({ fx: 'sprite', sprite: 'gift' })), a = new Screen(), b = new Screen();
  mine.render(a, 40); builtin.render(b, 40); // past the fade-in
  assert.notDeepEqual(a.px, b.px, 'the custom sprite must actually be used');
});

test('CLI flags: booleans do not swallow arguments, bad numbers are errors', () => {
  const run = (...args) => { try { return { out: execFileSync(process.execPath, [CLI, ...args], { encoding: 'utf8', stdio: 'pipe' }), code: 0 }; } catch (e) { return { out: String(e.stdout) + String(e.stderr), code: e.status }; } };
  const hello = here('../demos/hello.json');
  assert.equal(run('validate', '--json', hello).code, 0);
  assert.match(run('new', 'christmas', '--seed=7', '--message', '-- HELLO --', '--out', here('../out/test-new.json'), '--force').out, /seed 7/);
  assert.match(fs.readFileSync(here('../out/test-new.json'), 'utf8'), /-- HELLO --/);
  for (const args of [['render', hello, '--frame', 'abc'], ['render', hello, '--scale', '0'], ['contact', hello, '--cols', '0'], ['contact', hello, '--per', '0'], ['contact', hello, '--scene', 'nosuch'], ['new', 'christmas', '--seed', 'abc']])
    { const r = run(...args, '--out', here('../out/test-x.png')); assert.equal(r.code, 1, args.join(' ')); assert.match(r.out, /^error:/m); }
});
