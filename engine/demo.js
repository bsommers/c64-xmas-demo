// demo.js — turns a demo spec into something you can ask for any frame of.
//   const demo = new Demo(spec);  demo.render(screen, frameNumber);
// Rendering is a pure function of (spec, frame): same input → same pixels, always.
import { FPS, applyFade, hash, rnd, strHash } from './core.js';
import { FX } from './effects.js';
import { validate, resolveParams, resolveColor, sceneSeconds } from './spec.js';
import { compilePlaylist } from './music.js';

export class Demo {
  constructor(spec) {
    const v = validate(spec);
    if (v.errors.length) { const e = new Error('Invalid demo:\n  ' + v.errors.join('\n  ')); e.errors = v.errors; throw e; }
    this.spec = spec; this.warnings = v.warnings; this.seed = spec.seed | 0; this.title = spec.title || 'untitled';
    this.sprites = spec.sprites || null; // per-demo, never written into the shared sprite table
    const playlist = spec.music?.playlist ?? [];
    this.music = compilePlaylist(playlist, FPS);
    let t = 0;
    this.scenes = spec.scenes.map((sc, i) => {
      const secs = sceneSeconds(sc, playlist), start = Math.round(t * FPS); t += secs;
      const end = Math.round(t * FPS);
      return {
        name: sc.name || `scene${i + 1}`, index: i, start, len: end - start, seconds: secs,
        border: resolveColor(sc.border ?? 0), bg: resolveColor(sc.bg ?? 0),
        fadeIn: sc.fadeIn ?? 10, fadeOut: sc.fadeOut ?? 10,
        layers: sc.layers.map((ly) => ({
          def: FX[ly.fx], p: resolveParams(FX[ly.fx], ly),
          from: Math.round((ly.from ?? 0) * FPS), to: ly.to === undefined ? Infinity : Math.round(ly.to * FPS),
          base: hash(this.seed, strHash(ly.fx), ly.seed | 0),
        })),
      };
    });
    this.frames = Math.round(t * FPS); this.seconds = t;
  }
  sceneAt(frame) {
    const f = ((frame % this.frames) + this.frames) % this.frames;
    let lo = 0, hi = this.scenes.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (this.scenes[m].start <= f) lo = m; else hi = m - 1; }
    return this.scenes[lo];
  }
  scene(name) { return this.scenes.find((s) => s.name === name) || null; }
  render(s, frame) {
    const gf = ((Math.floor(frame) % this.frames) + this.frames) % this.frames, sc = this.sceneAt(gf), f = gf - sc.start, m = this.music;
    const mf = m.events.length ? gf % m.frames : -1, ph = mf >= 0 ? m.beat[mf] : (gf % 25) / 25;
    const c = {
      f, t: f / FPS, len: sc.len, gf, seed: this.seed, r: null, spr: this.sprites,
      kick: ph < 0 ? 0 : (1 - ph) * (1 - ph), lv: mf >= 0 ? [m.lv[0][mf], m.lv[1][mf], m.lv[2][mf], m.lv[3][mf]] : [0, 0, 0, 0],
    };
    s.clear(sc.bg); s.setBorder(sc.border);
    for (const ly of sc.layers) {
      if (f < ly.from || f >= ly.to) continue;
      const base = ly.base;
      c.r = (i, k = 0) => rnd(base, i, k);
      c.f = f - ly.from; c.t = c.f / FPS;
      ly.def.draw(s, ly.p, c);
    }
    const fi = sc.fadeIn > 0 && f < sc.fadeIn ? 8 - Math.floor((f / sc.fadeIn) * 8) : 0;
    const fo = sc.fadeOut > 0 && f >= sc.len - sc.fadeOut ? Math.ceil(((f - (sc.len - sc.fadeOut) + 1) / sc.fadeOut) * 8) : 0;
    applyFade(s, Math.max(fi, fo));
    return sc;
  }
}
