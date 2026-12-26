# C64 Christmas Demo + the C64 Demo Maker

[![test](https://github.com/bsommers/c64-xmas-demo/actions/workflows/test.yml/badge.svg)](https://github.com/bsommers/c64-xmas-demo/actions/workflows/test.yml)

A 40-years-late Commodore 64 style Christmas demo — and the toolkit that built it, so you can
make more for any holiday.

**▶ Watch it: <https://bsommers.github.io/c64-xmas-demo/>** (click, turn the sound on)
**★ Make your own: <https://bsommers.github.io/c64-xmas-demo/studio.html>**

![scenes from the Christmas demo](docs/screenshot.png)

Five minutes, seven scenes, six carols:

| scene | what happens | music |
|---|---|---|
| boot | fake 8-bit boot screen, `LOAD"XMAS-DEMO",8,1`, tape-loading border | — |
| title | raster bars through the border, big raster-coloured logo, VU meters, sine scroller | Deck the Halls |
| street | old town at night: gabled houses, church, lamps, chimney smoke, people (and dogs) out walking | God Rest Ye Merry, Gentlemen |
| sleigh-ride | parallax snowy forest, Santa and reindeer across the moon | Jingle Bells |
| fireside | fireplace, stockings, the big tree, a toy train, snow outside the window | Silent Night |
| demo-part | plasma, 3D spiral tree, wireframe gifts, rotozoom, DYCP-style scroller | Carol of the Bells |
| finale | fireworks over the town square, carollers, snowman | We Wish You a Merry Christmas |

Everything is drawn in real time on a 320×200, 16-colour virtual screen with a raster-addressable
border, at 50 fps. Music is synthesised live (pulse lead, fast chord arpeggios, filtered bass,
noise drums). All tunes are public-domain melodies or originals. No images, no samples, no
dependencies, no build step.

Keys: `SPACE` pause · `←` `→` previous/next scene · `M` mute · `C` CRT overlay · `F` fullscreen.

Touch (phones and tablets): tap the screen to go to the next scene, tap the left third to go back.
The buttons under (or beside) the screen do previous, pause, next, mute and fullscreen on any device.
The layout adapts to portrait and landscape, and the screen stays awake while the demo plays.

Other demos made with the same generator: add `?demo=demos/halloween.json` (or `newyear`,
`valentine`, `birthday`, `july4`, `hello`).

## Make a demo in 10 seconds (no AI required)

```sh
git clone https://github.com/bsommers/c64-xmas-demo && cd c64-xmas-demo
node tools/c64demo.mjs new halloween --title "SPOOKY 2027" --message "HI MOM" --seed 42 --out demos/spooky.json
node tools/c64demo.mjs serve          # → http://localhost:6464/?demo=demos/spooky.json
```

Needs only Node 18+. The generator is **deterministic**: the same holiday, text and seed always
produce byte-for-byte the same demo; a different seed gives a different cut (bar colours, speeds,
effect order, layouts). Holidays: `christmas halloween newyear valentine birthday july4`.

Three ways to work, all producing the same plain JSON file:

1. **Generator** — `c64demo new <holiday> …` (above), or the *Generate* button in the studio.
2. **Studio** — `studio.html`: JSON on the left, live preview on the right, scene buttons, scrubber,
   clickable effect catalogue, palette reference, autosave, download.
3. **By hand, old school** — open the JSON in any editor. [`demos/hello.json`](demos/hello.json) is a
   complete demo in 20 lines.

## The demo format

```json
{
  "c64demo": 1,
  "title": "HELLO WORLD",
  "seed": 64,
  "music": { "playlist": ["raster-rider"] },
  "scenes": [
    {
      "name": "hello",
      "duration": "song:raster-rider",
      "border": "black",
      "layers": [
        { "fx": "starfield", "mode": "warp" },
        { "fx": "rasterbars", "ramps": ["blue", "purple"], "target": "both" },
        { "fx": "text", "text": "HELLO", "y": 40, "scale": 5, "ramp": "gold", "bounce": 4 },
        { "fx": "snow", "from": 5 },
        { "fx": "scroller", "text": "GREETINGS ...   ", "y": 176, "scale": 2, "wave": 6 }
      ]
    }
  ]
}
```

- A demo is a list of **scenes** played in order, then looped.
- A scene is a stack of **layers**, drawn back to front. Each layer is one effect plus its parameters.
- `duration` is seconds, or `"song:<id>"` to last exactly as long as a song in the playlist.
- Scene keys: `name`, `duration`, `border`, `bg`, `fadeIn`, `fadeOut` (frames), `layers`.
- Every layer also takes `from` / `to` (seconds within the scene) and `seed`.
- Colours are `0`–`15` or names (`"lightblue"`); colour lists can be ramp names (`"gold"`, `"xmas"` …).
- `music.playlist` entries: a song name, `{ "song": "name", "bpm": 150, "id": "fast" }`,
  an inline song, or `{ "rest": 5 }`.
- Optional top-level `"sprites": { "name": ["..2..", ".222."] }` adds your own pixel art
  (each character is a hex colour, `.` is transparent).

Reference: [all effects and parameters](docs/EFFECTS.md) · [writing music](docs/MUSIC.md).

## The CLI

```
c64demo new <holiday> [--title T] [--message M] [--greetings "A,B"] [--author A] [--seed N] [--out F]
c64demo validate <demo.json> [--json]     precise errors with JSON paths and "did you mean"
c64demo info <demo.json>                  scene timeline and music
c64demo render <demo.json> --scene street+20 --out out/frame.png     any frame → PNG, headless
c64demo contact <demo.json>               every scene on one PNG contact sheet
c64demo hash <demo.json>                  determinism fingerprint
c64demo effects [name] | songs | colors | sprites | holidays
c64demo serve                             player + studio on localhost:6464
c64demo export <demo.json> --out DIR      standalone static site for one demo
```

Run it as `node tools/c64demo.mjs …`, or `npm link` once to get `c64demo` on your PATH.

## Determinism

Rendering is a pure function of `(demo JSON, frame number)` — no hidden state, no `Math.random`,
quantised trig tables. Any frame can be rendered alone, in any order, in the browser or headless
in Node, and comes out identical. `npm test` checks every shipped demo against a recorded
fingerprint (`test/golden.json`), and fuzzes every effect parameter across its allowed range.
`npm run crosscheck` renders the demos under both V8 (Node) and JavaScriptCore (Safari's engine,
macOS only) and compares them pixel for pixel.

## Working on it with an AI agent

[`AGENTS.md`](AGENTS.md) tells coding agents how to drive the toolkit: generate → validate →
render a contact sheet → look at it → adjust. The CLI is non-interactive and its errors are
written to be acted on.

## Layout

```
index.html        the player (GitHub Pages entry point)
studio.html       the editor
engine/           core.js (screen, palette, font) · effects.js · sprites.js · songs.js · music.js
                  spec.js (validation) · demo.js (timeline) · audio.js (synth) · player.js · templates.js
demos/            the demos (JSON)
tools/c64demo.mjs the CLI
docs/  test/
```

## License

[Apache License 2.0](LICENSE). The carol melodies are in the public domain; the arrangements and
the two original tunes (`raster-rider`, `crypt-crawl`) are covered by the same license.
Not affiliated with Commodore; "C64" is used descriptively for the style being imitated.
