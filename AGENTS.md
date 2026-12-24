# Agent guide — C64 Demo Maker

You are working in a zero-dependency toolkit for making C64-style demos. A demo is one JSON file
in `demos/`. The browser player (`index.html`) and the headless renderer (`tools/c64demo.mjs`)
run the same engine, so what you render in Node is what the user sees.

## The loop

```sh
node tools/c64demo.mjs new christmas --seed 7 --out demos/mine.json   # or write JSON by hand
node tools/c64demo.mjs validate demos/mine.json                       # exit 1 + one error per line
node tools/c64demo.mjs contact demos/mine.json --out out/contact.png  # then LOOK at the PNG
node tools/c64demo.mjs render demos/mine.json --scene street+12 --out out/f.png   # one frame, 2x
node tools/c64demo.mjs info demos/mine.json                           # timeline and song lengths
```

Always look at a contact sheet (read the PNG) before telling the user a demo is done. You cannot
hear the music; check `c64demo songs` / `info` for durations and keep to the built-in songs unless
asked for something new.

## Discovering what exists

- `c64demo effects` lists effects; `c64demo effects <name>` shows every parameter, type and default.
  `docs/EFFECTS.md` is the same thing, generated (`npm run docs`) — never edit it by hand.
- `c64demo songs`, `c64demo colors`, `c64demo sprites`, `c64demo holidays`.
- `demos/hello.json` is the minimal hand-written example; `demos/xmas.json` is the big one.

## Rules of the format

- Screen is 320×200; y grows downward. Layers draw back to front. Glyphs are 8×8 × `scale`,
  so a line fits `40 / scale` characters. Text is upper-case only; extra glyphs: `♥ ★ ♪`.
- Layer timing: `from` / `to` are seconds inside the scene. Use `"duration": "song:<id>"` so a
  scene ends with its song; keep the playlist order and scene order in step, and put a
  `{ "rest": N }` in the playlist for scenes without music (e.g. the boot scene).
- Colours: names or 0–15. Only the 16 C64 colours exist. Ramps: see `c64demo colors`.
- Unknown keys are errors (params) or warnings (scene/top level). Fix every one.

## Changing the engine

- Effects live in `engine/effects.js` as `fx(name, group, doc, params, draw)`. `draw(s, p, c)` must
  be a **pure function of its arguments**: no module state, no `Math.random`, no `Date`; use
  `c.r(i, k)` for randomness and `sin`/`cos` from `core.js`. Declare every parameter with a
  default and a doc string — validation, the studio and the docs are generated from them.
- Sprites: `engine/sprites.js` (rows of hex colour digits, `.` transparent).
- Songs: `engine/songs.js`, notation in `docs/MUSIC.md`. Only public-domain or original melodies.
- Holiday themes: `THEMES` in `engine/templates.js`; `makeDemo()` must stay deterministic.
- After any visual change: `npm test`. If the change was intended, `npm run golden`, re-run the
  tests, and regenerate the shipped demos with `npm run demos` if templates changed
  (then `npm run golden` again). Run `npm run docs` if effect params changed.

## Publishing

The repo root is the GitHub Pages site (`main` branch, `/`). Pushing to `main` publishes.
A new demo is reachable at `?demo=demos/<file>.json`; add a link in the `<nav>` of `index.html`
if it should be listed. `c64demo export` makes a standalone folder for a separate site.
