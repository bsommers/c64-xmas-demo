// player.js — browser runtime: canvas blitting, clock, transport and sound.
import { BW, BH, FPS, Screen, toRGBA } from './core.js';
import { Demo } from './demo.js';
import { Sid } from './audio.js';

export class Player {
  constructor(canvas, { onFrame, onError } = {}) {
    this.cv = canvas; canvas.width = BW; canvas.height = BH;
    this.g = canvas.getContext('2d'); this.img = this.g.createImageData(BW, BH);
    this.s = new Screen(); this.sid = null; this.demo = null; this.onFrame = onFrame; this.onError = onError;
    this.t0 = performance.now(); this.paused = false; this.pt = 0; this.last = -1; this.muted = false;
    // A throwing frame must not stop the loop: report it once per demo and keep going.
    const loop = () => { requestAnimationFrame(loop); try { this._draw(); } catch (e) { if (!this._failed) { this._failed = true; console.error(e); this.onError?.(e); } } };
    requestAnimationFrame(loop);
    // Browsers suspend audio on their own (tab switch, phone call, screen lock). The audio clock
    // is the master clock, so wake it when the page is visible again or the user touches it.
    // _pend is a synth still waiting for the browser to allow audio (autoplay policy).
    const wake = () => { const s = this.sid || this._pend; if (s && s.ctx && !this.paused && !document.hidden) s.resume().catch(() => {}); };
    document.addEventListener('visibilitychange', wake); for (const ev of ['pointerdown', 'pointerup', 'click', 'keydown']) addEventListener(ev, wake, true); // touch only unlocks audio when the finger lifts
  }
  // Load a spec. Throws (with .errors) if invalid — the previous demo keeps playing.
  load(spec, { keepTime = false } = {}) {
    const demo = new Demo(spec), t = keepTime ? this.time() : 0, hadSound = !!this.sid;
    if (this.sid) { this.sid.close(); this.sid = null; }
    this.demo = demo; this._failed = false; this.t0 = performance.now() - t * 1000; this.pt = t; this.last = -1;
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
    if (this._starting) await this._starting; // one AudioContext at a time
    const t = this.time();
    if (on && !this.sid) {
      const demo = this.demo, sid = new Sid(demo.music, { volume: demo.spec.music?.volume ?? 0.8 }); sid.muted = this.muted;
      this._pend = sid; this._starting = sid.start(t).finally(() => { this._starting = this._pend = null; }); await this._starting;
      if (this.demo !== demo) { sid.close(); return this.sound(true); } // a new demo was loaded meanwhile
      sid.mute(this.muted); sid.seek(this.time()); this.sid = sid; if (this.paused) sid.pause();
    }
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
