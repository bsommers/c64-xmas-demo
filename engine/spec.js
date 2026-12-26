// spec.js — the demo file format: validation with friendly, path-addressed error messages,
// and resolution of human-friendly values (colour names, ramp names) into engine values.
import { COLOR_NAMES, RAMPS } from './core.js';
import { FX } from './effects.js';
import { resolveEntry, compileSong, songDuration } from './music.js';

export const LAYER_KEYS = ['fx', 'from', 'to', 'seed', 'note'];
const SCENE_KEYS = ['name', 'duration', 'border', 'bg', 'fadeIn', 'fadeOut', 'layers', 'note'];
const TOP_KEYS = ['c64demo', 'title', 'author', 'seed', 'music', 'scenes', 'note', 'sprites'];

export function resolveColor(v) {
  if (Number.isInteger(v) && v >= -1 && v < 16) return v;
  if (typeof v === 'string') { const k = v.toLowerCase().replace(/[\s_-]/g, ''); if (k === 'none') return -1; if (Object.hasOwn(COLOR_NAMES, k)) return COLOR_NAMES[k]; }
  return null;
}
export function resolveColors(v) {
  if (v === null || v === undefined) return null;
  if (typeof v === 'string' && Object.hasOwn(RAMPS, v)) return RAMPS[v];
  const arr = Array.isArray(v) ? v : [v], out = arr.map(resolveColor);
  return out.length && out.every((c) => c !== null && c >= 0) ? out : undefined;
}
function lev(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
const nearest = (w, list) => { const s = [...list].sort((a, b) => lev(w, a) - lev(w, b))[0]; return s && lev(w, s) <= Math.max(2, w.length / 2) ? ` Did you mean "${s}"?` : ''; };
const COLHELP = `a colour index 0-15 or name (${Object.keys(COLOR_NAMES).filter((k) => !/gray|pink/.test(k)).join(', ')})`;

function resolveValue(def, v) { // → [value, errorMessage]
  switch (def.t) {
    case 'num': return typeof v !== 'number' || !Number.isFinite(v) ? [null, 'expected a number'] : v < def.min || v > def.max ? [null, `expected a number from ${def.min} to ${def.max}`] : [v];
    case 'bool': return typeof v === 'boolean' ? [v] : [null, 'expected true or false'];
    case 'str': return typeof v === 'string' ? [v] : [null, 'expected a string'];
    case 'enum': return def.opts.includes(v) ? [v] : [null, `expected one of: ${def.opts.join(', ')}`];
    case 'color': { const c = resolveColor(v); return c === null || (c < 0 && !def.none) ? [null, `expected ${COLHELP}${def.none ? ', or "none"' : ''}`] : [c]; }
    case 'colors': { const c = resolveColors(v); return c === undefined || (c === null && def.d !== null) ? [null, `expected a ramp name (${Object.keys(RAMPS).join(', ')}) or a list of colours`] : [c]; }
    case 'ramps': {
      if (!Array.isArray(v) || !v.length) return [null, 'expected a list of ramps, e.g. ["red", "gold", [6,14,3,1,3,14,6]]'];
      const out = v.map(resolveColors); return out.some((r) => !r) ? [null, `each ramp must be a ramp name (${Object.keys(RAMPS).join(', ')}) or a list of colours`] : [out];
    }
    default: { const e = def.check ? def.check(v) : null; return e ? [null, e] : [v]; }
  }
}

// Merge a layer's params over the effect defaults. Pushes problems to errs (if given).
export function resolveParams(def, layer, path = '', errs = null) {
  const p = {};
  for (const k in def.params) p[k] = resolveValue(def.params[k], def.params[k].d)[0];
  for (const k in layer) {
    if (LAYER_KEYS.includes(k)) continue;
    if (!(k in def.params)) { errs?.push(`${path}.${k}: "${def.name}" has no parameter "${k}".${nearest(k, Object.keys(def.params))} Valid: ${Object.keys(def.params).join(', ')}`); continue; }
    const [v, e] = resolveValue(def.params[k], layer[k]);
    if (e) errs?.push(`${path}.${k}: ${e} (got ${JSON.stringify(layer[k])})`); else p[k] = v;
  }
  return p;
}

export function sceneSeconds(sc, playlist) {
  if (typeof sc.duration === 'number') return sc.duration >= 0.02 && Number.isFinite(sc.duration) ? sc.duration : null; // at least one frame
  if (typeof sc.duration === 'string' && sc.duration.startsWith('song:')) return songDuration(sc.duration.slice(5), playlist);
  return null;
}

// → { errors: [...], warnings: [...] }   (never throws)
export function validate(spec) {
  const errors = [], warnings = [];
  if (!spec || typeof spec !== 'object' || Array.isArray(spec)) return { errors: ['demo must be a JSON object'], warnings };
  for (const k in spec) if (!TOP_KEYS.includes(k)) warnings.push(`${k}: unknown top-level key (ignored).${nearest(k, TOP_KEYS)}`);
  if (spec.seed !== undefined && !Number.isInteger(spec.seed)) errors.push('seed: expected an integer');
  for (const k of ['title', 'author']) if (spec[k] !== undefined && typeof spec[k] !== 'string') errors.push(`${k}: expected a string`);
  if (spec.music !== undefined && (!spec.music || typeof spec.music !== 'object' || Array.isArray(spec.music))) { errors.push('music: expected an object like {"playlist": [...]}'); return { errors, warnings }; }
  const vol = spec.music?.volume; if (vol !== undefined && !(typeof vol === 'number' && vol >= 0 && vol <= 1.5)) errors.push('music.volume: expected a number from 0 to 1.5');
  if (spec.scenes?.length > 500) return { errors: ['scenes: at most 500 scenes'], warnings };
  if (spec.sprites !== undefined) {
    if (!spec.sprites || typeof spec.sprites !== 'object' || Array.isArray(spec.sprites)) errors.push('sprites: expected an object of name → rows');
    else for (const k of Object.keys(spec.sprites)) { const r = spec.sprites[k]; if (!Array.isArray(r) || !r.length || r.length > 64 || !r.every((x) => typeof x === 'string' && x.length <= 64 && /^[0-9a-fA-F.]*$/.test(x))) errors.push(`sprites.${k}: expected a list of up to 64 rows of hex colour digits ("." = transparent)`); }
  }
  const playlist = spec.music?.playlist ?? [];
  if (!Array.isArray(playlist)) errors.push('music.playlist: expected a list');
  else if (playlist.length > 64) errors.push('music.playlist: at most 64 entries');
  else playlist.forEach((e, i) => { try { const r = resolveEntry(e); if (r.song) compileSong(r.song); } catch (err) { errors.push(`music.playlist[${i}]: ${err.message}`); } });
  if (!Array.isArray(spec.scenes) || !spec.scenes.length) { errors.push('scenes: expected a non-empty list of scenes'); return { errors, warnings }; }
  spec.scenes.forEach((sc, si) => {
    const sp = `scenes[${si}]${sc && typeof sc.name === 'string' && sc.name ? `(${sc.name})` : ''}`;
    if (!sc || typeof sc !== 'object' || Array.isArray(sc)) { errors.push(`${sp}: expected an object`); return; }
    if (sc.name !== undefined && typeof sc.name !== 'string') errors.push(`${sp}.name: expected a string`);
    for (const k in sc) if (!SCENE_KEYS.includes(k)) warnings.push(`${sp}.${k}: unknown scene key (ignored).${nearest(k, SCENE_KEYS)}`);
    const secs = Array.isArray(playlist) ? sceneSeconds(sc, playlist) : null;
    if (secs !== null && secs > 3600) errors.push(`${sp}.duration: a scene can be at most 3600 seconds`);
    if (secs === null) errors.push(`${sp}.duration: expected seconds (at least 0.02) or "song:<id>" naming a song (got ${JSON.stringify(sc.duration)})`);
    for (const k of ['border', 'bg']) if (sc[k] !== undefined && (resolveColor(sc[k]) === null || resolveColor(sc[k]) < 0)) errors.push(`${sp}.${k}: expected ${COLHELP}`);
    for (const k of ['fadeIn', 'fadeOut']) if (sc[k] !== undefined && !(typeof sc[k] === 'number' && sc[k] >= 0 && sc[k] <= 1e6)) errors.push(`${sp}.${k}: expected a number of frames >= 0`);
    if (!Array.isArray(sc.layers)) { errors.push(`${sp}.layers: expected a list of layers`); return; }
    sc.layers.forEach((ly, li) => {
      const lp = `${sp}.layers[${li}]`;
      if (!ly || typeof ly !== 'object' || Array.isArray(ly)) { errors.push(`${lp}: expected an object like {"fx": "snow"}`); return; }
      const def = typeof ly.fx === 'string' && Object.hasOwn(FX, ly.fx) ? FX[ly.fx] : null;
      if (!def) { errors.push(`${lp}.fx: unknown effect ${JSON.stringify(ly.fx)}.${typeof ly.fx === 'string' ? nearest(ly.fx, Object.keys(FX)) : ''} Run "c64demo effects" for the list.`); return; }
      for (const k of ['from', 'to', 'seed']) if (ly[k] !== undefined && !(typeof ly[k] === 'number' && Number.isFinite(ly[k]))) errors.push(`${lp}.${k}: expected a number`);
      if (secs !== null && typeof ly.from === 'number' && ly.from >= secs) warnings.push(`${lp}.from: ${ly.from}s is after the scene ends (${secs.toFixed(1)}s) — layer never shows`);
      resolveParams(def, ly, `${lp}(${ly.fx})`, errors);
    });
  });
  return { errors, warnings };
}
