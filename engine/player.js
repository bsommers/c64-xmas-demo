// player.js — browser runtime: canvas blitting, clock, transport and sound.
import { BW, BH, FPS, Screen, toRGBA } from './core.js';
import { Demo } from './demo.js';
import { Sid } from './audio.js';

export class Player {
  constructor(canvas, { onFrame } = {}) {
    this.cv = canvas; canvas.width = BW; canvas.height = BH;
    this.g = canvas.getContext('2d'); this.img = this.g.createImageData(BW, BH);
    this.s = new Screen(); this.sid = null; this.demo = null; this.onFrame = onFrame;
    this.t0 = performance.now(); this.paused = false; this.pt = 0; this.last = -1; this.muted = false;
    const loop = () => { this._draw(); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  }
  // Load a spec. Throws (with .errors) if invalid — the previous demo keeps playing.
  load(spec, { keepTime = false } = {}) {
    const demo = new Demo(spec), t = keepTime ? this.time() : 0, hadSound = !!this.sid;
    if (this.sid) { this.sid.close(); this.sid = null; }
    this.demo = demo; this.t0 = performance.now() - t * 1000; this.pt = t; this.last = -1;
    if (hadSound) this.sound(true);
    return demo;
  }
  time() { return Math.max(0, this.sid ? this.sid.time() : this.paused ? this.pt : (performance.now() - this.t0) / 1000); }
  seek(t) { t = Math.max(0, t); if (this.sid) this.sid.seek(t); this.t0 = performance.now() - t * 1000; this.pt = t; this.last = -1; }
  seekScene(delta) {
    const d = this.demo, cur = d.sceneAt(Math.floor(this.time() * FPS)), n = d.scenes.length;
    const loops = Math.floor((this.time() * FPS) / d.frames), i = cur.index + delta;
    this.seek(((loops + Math.floor(i / n)) * d.frames + d.scenes[((i % n) + n) % n].start) / FPS + 0.001);
  }
  async sound(on) {
    const t = this.time();
    if (on && !this.sid) { const sid = new Sid(this.demo.music, { volume: this.demo.spec.music?.volume ?? 0.8 }); sid.muted = this.muted; await sid.start(t); this.sid = sid; if (this.paused) sid.pause(); }
    else if (!on && this.sid) { this.sid.close(); this.sid = null; this.t0 = performance.now() - t * 1000; this.pt = t; }
  }
  mute(on) { this.muted = on; this.sid?.mute(on); }
  pause(p = !this.paused) {
    if (p === this.paused) return; const t = this.time(); this.paused = p;
    if (this.sid) { if (p) this.sid.pause(); else this.sid.resume(); }
    this.pt = t; this.t0 = performance.now() - t * 1000;
  }
  _draw() {
    if (!this.demo) return;
    const f = Math.floor(this.time() * FPS); if (f === this.last) return; this.last = f;
    const sc = this.demo.render(this.s, f);
    toRGBA(this.s, this.img.data); this.g.putImageData(this.img, 0, 0);
    this.onFrame?.(f, sc, this.demo);
  }
}
