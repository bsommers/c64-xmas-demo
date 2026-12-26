// audio.js — a little SID-flavoured WebAudio synth (browser only).
// Plays the event list produced by music.js: pulse/saw/triangle lead, 50Hz-style chord
// arpeggios, filtered bass and noise drums. The audio clock is the demo's master clock.
const mtof = (n) => 440 * Math.pow(2, (n - 69) / 12);

export class Sid {
  constructor(music, { volume = 0.8 } = {}) { this.music = music; this.volume = volume; this.ctx = null; this.muted = false; this.waves = {}; }
  async start(at = 0) {
    const AC = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AC({ latencyHint: 'interactive' });
    const n = this.ctx.sampleRate, buf = this.ctx.createBuffer(1, n, n), d = buf.getChannelData(0);
    let x = 22222; for (let i = 0; i < n; i++) { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; d[i] = ((x >>> 0) / 2147483648) - 1; }
    this.noise = buf;
    this.ctx.onstatechange = () => this.onState?.(this.ctx?.state);
    this._chain(); this.seek(at);
    this.timer = setInterval(() => this._tick(), 60);
    try { await this.ctx.resume(); } catch { /* autoplay policy: resumes on next gesture */ }
  }
  _chain() { // built once; seek() only swaps the input gain so old voices are cut off
    const c = this.ctx;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 7500;
    const comp = c.createDynamicsCompressor();
    const delay = c.createDelay(1); delay.delayTime.value = 0.23; const fb = c.createGain(); fb.gain.value = 0.28; const wet = c.createGain(); wet.gain.value = 0.22;
    this.fx = lp;
    lp.connect(comp); lp.connect(delay); delay.connect(fb); fb.connect(delay); delay.connect(wet); wet.connect(comp); comp.connect(c.destination);
  }
  // Never reports earlier than the last seek target (the 60ms scheduling lead is hidden).
  time() { return this.ctx ? Math.max(this.at0, this.ctx.currentTime - this.base) : 0; }
  seek(at) {
    if (this.out) { try { this.out.disconnect(); } catch { /* */ } }
    this.out = this.ctx.createGain(); this.out.gain.value = this.muted ? 0 : this.volume * 0.5; this.out.connect(this.fx);
    this.at0 = at;
    const m = this.music; this.base = this.ctx.currentTime + 0.06 - at;
    if (!m.events.length) return;
    const local = ((at % m.dur) + m.dur) % m.dur; this.loop = Math.floor(at / m.dur);
    let i = 0; while (i < m.events.length && m.events[i].t < local) i++;
    this.idx = i; if (i >= m.events.length) { this.idx = 0; this.loop++; }
  }
  pause() { return this.ctx.suspend(); }
  resume() { return this.ctx.resume(); }
  mute(on) { this.muted = on; if (this.out) this.out.gain.value = on ? 0 : this.volume * 0.5; }
  close() { clearInterval(this.timer); if (!this.ctx) return; this.ctx.onstatechange = null; try { this.ctx.close(); } catch { /* */ } this.ctx = null; }
  _tick() {
    const m = this.music; if (!this.ctx || !m.events.length || this.ctx.state !== 'running') return;
    const until = this.time() + (document.hidden ? 2.5 : 0.35);
    for (let guard = 0; guard < 4000; guard++) {
      const e = m.events[this.idx], t = e.t + this.loop * m.dur; if (t > until) break;
      this._play(e, Math.max(this.ctx.currentTime, this.base + t));
      if (++this.idx >= m.events.length) { this.idx = 0; this.loop++; }
    }
  }
  _pulse(duty) {
    if (!this.waves[duty]) { const N = 40, re = new Float32Array(N), im = new Float32Array(N); for (let k = 1; k < N; k++) re[k] = (2 / (k * Math.PI)) * Math.sin(k * Math.PI * duty); this.waves[duty] = this.ctx.createPeriodicWave(re, im); }
    return this.waves[duty];
  }
  _osc(wave) {
    const o = this.ctx.createOscillator();
    if (wave === 'saw') o.type = 'sawtooth'; else if (wave === 'triangle') o.type = 'triangle'; else if (wave === 'square') o.type = 'square'; else o.setPeriodicWave(this._pulse(wave === 'thin' ? 0.2 : 0.38));
    return o;
  }
  _env(when, dur, peak, a, sus, rel) {
    const g = this.ctx.createGain(); g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(peak, when + a);
    g.gain.setTargetAtTime(peak * sus, when + a, 0.09); g.gain.setTargetAtTime(0, when + dur, rel / 3); g.connect(this.out); return g;
  }
  _play(e, when) {
    const c = this.ctx;
    if (e.v === 0) {
      const o = this._osc(e.w), g = this._env(when, e.d, e.w === 'triangle' ? 0.5 : 0.3, 0.012, 0.65, 0.12);
      o.frequency.setValueAtTime(mtof(e.n), when);
      if (e.d > 0.28) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = 5.8; lg.gain.setValueAtTime(0, when + 0.14); lg.gain.linearRampToValueAtTime(mtof(e.n) * 0.008, when + 0.32); l.connect(lg); lg.connect(o.frequency); l.start(when); l.stop(when + e.d + 0.3); }
      o.connect(g); o.start(when); o.stop(when + e.d + 0.35);
    } else if (e.v === 1) {
      const o = this._osc('thin'), g = this._env(when, e.d, 0.13, 0.004, 0.5, 0.08);
      for (let k = 0, t = when; t < when + e.d; t += 0.022, k++) o.frequency.setValueAtTime(mtof(e.ns[k % e.ns.length] + (k % (e.ns.length * 2) >= e.ns.length ? 12 : 0)), t);
      o.connect(g); o.start(when); o.stop(when + e.d + 0.25);
    } else if (e.v === 2) {
      const o = this._osc('saw'), f = c.createBiquadFilter(), g = this._env(when, e.d, 0.42, 0.006, 0.6, 0.06);
      f.type = 'lowpass'; f.Q.value = 4; f.frequency.setValueAtTime(1400, when); f.frequency.exponentialRampToValueAtTime(380, when + 0.12);
      o.frequency.setValueAtTime(mtof(e.n), when); o.connect(f); f.connect(g); o.start(when); o.stop(when + e.d + 0.2);
    } else {
      const g = c.createGain(); g.connect(this.out);
      if (e.k === 'kick') {
        const o = c.createOscillator(); o.frequency.setValueAtTime(170, when); o.frequency.exponentialRampToValueAtTime(42, when + 0.1);
        g.gain.setValueAtTime(0.75, when); g.gain.exponentialRampToValueAtTime(0.001, when + 0.16); o.connect(g); o.start(when); o.stop(when + 0.18);
      } else {
        const s = c.createBufferSource(), f = c.createBiquadFilter(), hat = e.k === 'hat'; s.buffer = this.noise;
        f.type = hat ? 'highpass' : 'bandpass'; f.frequency.value = hat ? 7500 : 1900; f.Q.value = 0.8;
        g.gain.setValueAtTime(hat ? 0.11 : 0.34, when); g.gain.exponentialRampToValueAtTime(0.001, when + (hat ? 0.04 : 0.13));
        s.connect(f); f.connect(g); s.start(when, (when * 7.3) % 0.5); s.stop(when + 0.16);
      }
    }
  }
}
