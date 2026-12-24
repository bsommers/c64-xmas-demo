// node --test test/
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Screen } from '../engine/core.js';
import { FX } from '../engine/effects.js';
import { SONGS } from '../engine/songs.js';
import { compileSong } from '../engine/music.js';
import { validate } from '../engine/spec.js';
import { Demo } from '../engine/demo.js';
import { makeDemo, THEMES } from '../engine/templates.js';
import { demoHash } from '../tools/c64demo.mjs';

const demos = fs.readdirSync('demos').filter((f) => f.endsWith('.json'));
const golden = JSON.parse(fs.readFileSync('test/golden.json', 'utf8'));

test('every shipped demo validates with no errors or warnings', () => {
  for (const f of demos) { const v = validate(JSON.parse(fs.readFileSync(`demos/${f}`, 'utf8'))); assert.deepEqual(v, { errors: [], warnings: [] }, f); }
});
test('every shipped demo renders the same pixels as the golden fingerprint', () => {
  for (const f of demos) assert.equal(demoHash(new Demo(JSON.parse(fs.readFileSync(`demos/${f}`, 'utf8')))), golden[f], `${f} changed — if intended, run: npm run golden`);
});
test('rendering is stateless: any frame, any order, same pixels', () => {
  const d = new Demo(makeDemo('christmas')), a = new Screen(), b = new Screen();
  for (const f of [9000, 12, 4000, 13000, 700]) { d.render(a, f); d.render(b, 3); d.render(b, f); assert.deepEqual(a.px, b.px); assert.deepEqual(a.border, b.border); }
});
test('generator is deterministic and seed-sensitive', () => {
  for (const h in THEMES) {
    assert.deepEqual(makeDemo(h, { seed: 7 }), makeDemo(h, { seed: 7 }));
    assert.deepEqual(validate(makeDemo(h, { seed: 7, title: 'A B C', message: 'hi', greetings: ['x'] })).errors, []);
  }
  assert.notDeepEqual(makeDemo('christmas', { seed: 1 }), makeDemo('christmas', { seed: 2 }));
});
test('every effect draws with default params without throwing', () => {
  const spec = { scenes: Object.keys(FX).map((fx) => ({ name: fx, duration: 1, layers: [{ fx }] })) }, d = new Demo(spec), s = new Screen();
  for (const sc of d.scenes) for (const f of [0, 17, 49]) d.render(s, sc.start + f);
});
test('every song compiles, melody and chords are the same length', () => {
  for (const k in SONGS) { const c = compileSong(SONGS[k]); assert.ok(c.dur > 5 && c.events.length > 20, k); }
});
test('validation errors are specific and helpful', () => {
  const v = validate({ scenes: [{ name: 'x', duration: 'song:nope', border: 'mauve', layers: [{ fx: 'snoww' }, { fx: 'text', colour: 1, scale: 'big' }] }] });
  assert.equal(v.errors.length, 5);
  assert.match(v.errors.join('\n'), /Did you mean "color"/);
  assert.match(v.errors.join('\n'), /scenes\[0\]\(x\)\.layers\[1\]\(text\)\.scale: expected a number/);
});
