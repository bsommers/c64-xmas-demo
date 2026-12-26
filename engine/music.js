// music.js — compiles the text song notation into a flat, deterministic list of note events.
// Pure JS (no audio here): the browser plays the events with WebAudio (audio.js), and the
// renderer uses the same events to drive beat-synced visuals.
import { SONGS } from './songs.js';

const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const QUAL = { '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11], dim: [0, 3, 6], sus4: [0, 5, 7] };
export const BASS_STYLES = ['root5', 'waltz', 'drive', 'long', 'none'];
export const ARP_STYLES = ['on', 'offbeat', 'none'];
export const DRUM_STYLES = ['four', 'waltz', 'sleigh', 'march', 'none'];
export const LEAD_WAVES = ['pulse', 'saw', 'triangle', 'square'];

function noteNum(s) {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(s); if (!m) return null;
  return 12 * (+m[3] + 1) + SEMI[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}
function parseChord(s) {
  const m = /^([A-G])([#b]?)(maj7|m7|m|7|dim|sus4)?$/.exec(s); if (!m) return null;
  return { pc: mod12(SEMI[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0)), iv: QUAL[m[3] || ''] };
}
const mod12 = (n) => ((n % 12) + 12) % 12;
const toks = (s) => String(s || '').split(/[\s|]+/).filter(Boolean).map((t) => { const [n, l] = t.split(':'); return { n, len: l === undefined ? null : +l, raw: t }; });

// → { title, dur (seconds), bpm, events: [{t, d, v, n | ns | k}] }   v: 0 lead, 1 arp, 2 bass, 3 drums
export function compileSong(song) {
  if (!song || typeof song !== 'object') throw new Error('song must be an object');
  if (!(typeof song.bpm === 'number' && song.bpm >= 20 && song.bpm <= 999)) throw new Error('song.bpm must be a number from 20 to 999');
  for (const k of ['step', 'bar', 'repeat']) if (song[k] !== undefined && !(Number.isInteger(song[k]) && song[k] >= 1 && song[k] <= 64)) throw new Error(`song.${k} must be an integer from 1 to 64`);
  for (const k of ['transpose', 'pickup']) if (song[k] !== undefined && !(Number.isInteger(song[k]) && Math.abs(song[k]) <= 48)) throw new Error(`song.${k} must be an integer from -48 to 48`);
  for (const k of ['melody', 'chords']) if (song[k] !== undefined && typeof song[k] !== 'string') throw new Error(`song.${k} must be a string`);
  if (song.style !== undefined && (!song.style || typeof song.style !== 'object')) throw new Error('song.style must be an object');
  const spb = song.step || 2, bar = song.bar || 8, st = 60 / song.bpm / spb, tr = song.transpose || 0, pick = song.pickup || 0;
  const style = { lead: 'pulse', arp: 'on', bass: 'root5', drums: 'four', ...(song.style || {}) };
  if (!LEAD_WAVES.includes(style.lead)) throw new Error(`style.lead "${style.lead}" must be one of ${LEAD_WAVES.join(', ')}`);
  if (!ARP_STYLES.includes(style.arp)) throw new Error(`style.arp "${style.arp}" must be one of ${ARP_STYLES.join(', ')}`);
  if (!BASS_STYLES.includes(style.bass)) throw new Error(`style.bass "${style.bass}" must be one of ${BASS_STYLES.join(', ')}`);
  if (!DRUM_STYLES.includes(style.drums)) throw new Error(`style.drums "${style.drums}" must be one of ${DRUM_STYLES.join(', ')}`);
  const ev = [];
  let pos = 0;
  for (const t of toks(song.melody)) {
    const len = t.len ?? 1; if (!(len > 0 && len <= 256)) throw new Error(`bad note length in "${t.raw}"`);
    if (t.n !== 'R' && t.n !== '-') {
      const n = noteNum(t.n); if (n === null) throw new Error(`bad melody note "${t.raw}" (expected e.g. C4, F#5:2, Bb3:4 or R:2)`);
      ev.push({ t: pos * st, d: len * st * 0.92, v: 0, n: n + tr, w: style.lead });
    }
    pos += len;
  }
  let cpos = 0;
  for (const t of toks(song.chords)) {
    const len = t.len ?? bar; if (!(len > 0 && len <= 256)) throw new Error(`bad chord length in "${t.raw}"`);
    if (t.n !== 'R' && t.n !== '-') {
      const ch = parseChord(t.n); if (!ch) throw new Error(`bad chord "${t.raw}" (expected e.g. C, Am, G7, Dm7, Bdim)`);
      const root = 36 + (ch.pc > 7 ? ch.pc - 12 : ch.pc) + (tr % 12 === 0 ? 0 : tr), ns = ch.iv.map((i) => 60 + ch.pc + i + (tr % 12 === 0 ? 0 : tr));
      for (let b = 0; b < len; b += spb) {
        const inBar = mod(cpos + b - pick, bar), beat = Math.floor(inBar / spb), d = Math.min(spb, len - b);
        if (style.arp === 'on' || (style.arp === 'offbeat' && inBar !== 0)) ev.push({ t: (cpos + b) * st, d: d * st * 0.85, v: 1, ns });
        if (style.bass === 'root5') ev.push({ t: (cpos + b) * st, d: d * st * 0.8, v: 2, n: root + (beat & 1 ? 7 : 0) });
        else if (style.bass === 'waltz' && inBar === 0) ev.push({ t: (cpos + b) * st, d: spb * st * 1.6, v: 2, n: root });
        else if (style.bass === 'drive') for (let q = 0; q < d; q++) ev.push({ t: (cpos + b + q) * st, d: st * 0.75, v: 2, n: root + ((b + q) & 1 ? 12 : 0) });
      }
      if (style.bass === 'long') ev.push({ t: cpos * st, d: len * st * 0.95, v: 2, n: root });
    }
    cpos += len;
  }
  const total = Math.max(pos, cpos);
  if (total > 8192) throw new Error('song is too long (more than 8192 steps)');
  if (style.drums !== 'none') for (let s = pick; s < total; s++) {
    const inBar = (s - pick) % bar, onBeat = inBar % spb === 0, beat = inBar / spb, t = s * st;
    const hit = (k) => ev.push({ t, d: 0.1, v: 3, k });
    if (style.drums === 'four') { if (onBeat) hit(beat & 1 ? 'snare' : 'kick'); else hit('hat'); }
    else if (style.drums === 'waltz') { if (inBar === 0) hit('kick'); else if (onBeat) hit('hat'); }
    else if (style.drums === 'sleigh') { hit('hat'); if (onBeat) hit(beat & 1 ? 'snare' : 'kick'); }
    else if (style.drums === 'march') { if (onBeat) hit('kick'); if (onBeat && beat & 1) hit('snare'); if (inBar >= bar - 2) hit('snare'); }
  }
  const one = total * st, rep = Math.max(1, song.repeat || 1), all = [];
  for (let r = 0; r < rep; r++) for (const e of ev) all.push({ ...e, t: e.t + r * one });
  all.sort((a, b) => a.t - b.t || a.v - b.v);
  return { title: song.title || song.id || 'untitled', dur: one * rep, bpm: song.bpm, events: all };
}
const mod = (a, n) => ((a % n) + n) % n;

// Resolve a playlist entry to { id, song } | { rest }.  Entries:
//   "jingle-bells"                       a built-in song
//   { song: "jingle-bells", bpm: 180 }   a built-in song with overrides (bpm, repeat, transpose, style)
//   { id: "my-tune", bpm, melody, ... }  an inline song
//   { rest: 5 }                          silence, in seconds
export function resolveEntry(e) {
  if (typeof e === 'string') { if (!Object.hasOwn(SONGS, e)) throw new Error(`unknown song "${e}". Built-in songs: ${Object.keys(SONGS).join(', ')}`); return { id: e, song: SONGS[e] }; }
  if (e && typeof e === 'object') {
    if (e.rest !== undefined) { if (!(typeof e.rest === 'number' && e.rest >= 0 && e.rest <= 3600)) throw new Error('rest must be a number of seconds from 0 to 3600'); return { rest: e.rest }; }
    if (typeof e.song === 'string') {
      if (!Object.hasOwn(SONGS, e.song)) throw new Error(`unknown song "${e.song}". Built-in songs: ${Object.keys(SONGS).join(', ')}`);
      const { song, id, ...over } = e;
      return { id: id || song, song: { ...SONGS[song], ...over, style: { ...SONGS[song].style, ...(over.style || {}) } } };
    }
    if (e.melody || e.chords) return { id: e.id || e.title || 'inline', song: e };
  }
  throw new Error('playlist entry must be a song name, {song, ...overrides}, an inline song {id, bpm, melody, chords}, or {rest: seconds}');
}

// Seconds for "song:<id>" durations. Looks in the playlist first (so overrides count), then the song book.
export function songDuration(id, playlist = []) {
  for (const e of playlist) { try { const r = resolveEntry(e); if (r.id === id) return compileSong(r.song).dur; } catch { /* reported by validate */ } }
  if (Object.hasOwn(SONGS, id)) return compileSong(SONGS[id]).dur;
  return null;
}

// Envelope decay tables built by repeated multiplication, so levels are bit-identical on every
// JS engine (Math.pow is not guaranteed to be).
const powTab = (b) => { const t = new Float64Array(64); t[0] = 1; for (let i = 1; i < 64; i++) t[i] = t[i - 1] * b; return t; };
const P72 = powTab(0.72), P86 = powTab(0.86), P70 = powTab(0.7), decay = (t, n) => (n < 64 ? t[n] : 0);

// → { dur, frames, events, segs: [{id,title,t0,t1,bpm}], lv: [4 x Float32Array], beat: Float32Array }
export function compilePlaylist(playlist = [], fps = 50) {
  const events = [], segs = [];
  let t = 0;
  for (const e of playlist) {
    const r = resolveEntry(e);
    if (r.rest !== undefined) { segs.push({ id: null, title: '(rest)', t0: t, t1: t + r.rest, bpm: 0 }); t += r.rest; continue; }
    const c = compileSong(r.song);
    for (const x of c.events) events.push({ ...x, t: x.t + t });
    segs.push({ id: r.id, title: c.title, t0: t, t1: t + c.dur, bpm: c.bpm }); t += c.dur;
  }
  const frames = Math.max(1, Math.round(t * fps)), lv = [0, 1, 2, 3].map(() => new Float32Array(frames)), beat = new Float32Array(frames).fill(-1);
  for (const e of events) {
    const f0 = Math.floor(e.t * fps), f1 = Math.floor((e.t + e.d) * fps), a = lv[e.v];
    for (let f = f0; f < Math.min(frames, f1 + 10); f++) {
      const v = e.v === 3 ? decay(P72, f - f0) * (e.k === 'hat' ? 0.5 : 1) : f <= f1 ? Math.max(0.5, decay(P86, f - f0)) : 0.5 * decay(P70, f - f1);
      if (v > a[f]) a[f] = v;
    }
  }
  for (const s of segs) if (s.bpm) for (let f = Math.round(s.t0 * fps); f < Math.min(frames, Math.round(s.t1 * fps)); f++) { const b = ((f / fps - s.t0) * s.bpm) / 60; beat[f] = b - Math.floor(b); }
  return { dur: t, frames, events, segs, lv, beat };
}
