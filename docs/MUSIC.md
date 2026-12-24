# Writing music

Songs are plain text. The compiler (`engine/music.js`) turns a melody line and a chord line into
a four-part arrangement: **lead**, fast **arpeggio** chords, **bass** and noise **drums**.

```json
{
  "id": "my-tune",
  "title": "My Tune",
  "bpm": 132,
  "step": 2,
  "bar": 8,
  "pickup": 0,
  "melody": "G4:3 F4 E4:2 D4:2 | C4:2 D4:2 E4:2 C4:2",
  "chords": "C G:4 C:4",
  "style": { "lead": "pulse", "arp": "on", "bass": "root5", "drums": "four" },
  "repeat": 2
}
```

| field | meaning |
|---|---|
| `bpm` | quarter notes per minute |
| `step` | steps per quarter note (`2` = the unit is an eighth note) |
| `bar` | steps per bar (`8` = 4/4 in eighths, `6` = 3/4 or 6/8) |
| `pickup` | steps of upbeat before the first full bar (keeps drums and bass on the beat) |
| `melody` | `NOTE:length` tokens. Note = letter, optional `#`/`b`, octave (`C4` is middle C). Length in steps, default 1, fractions allowed (`G4:1.5`). `R:2` is a rest. `\|` is ignored — use it to mark bars. |
| `chords` | `Chord:length` tokens, default length = one bar. `C  Am  G7  Dm7  Cmaj7  Bdim  Gsus4`. `R` for no chord. |
| `transpose` | semitones |
| `repeat` | play the whole song N times |

Styles:

| key | values |
|---|---|
| `lead` | `pulse` `saw` `triangle` `square` |
| `arp` | `on` (every beat) · `offbeat` (skips beat 1: oom-**pah-pah**) · `none` |
| `bass` | `root5` (alternating root/fifth) · `waltz` (root on beat 1) · `drive` (eighth-note octaves) · `long` · `none` |
| `drums` | `four` (kick/snare/hat) · `waltz` · `sleigh` (bells on every step) · `march` · `none` |

Use a song in a demo by putting it in `music.playlist` — by name for the built-in ones
(`c64demo songs`), with overrides (`{ "song": "jingle-bells", "bpm": 190, "id": "fast-bells" }`),
or inline as above. A scene with `"duration": "song:my-tune"` lasts exactly as long as the song.

Tip: make the melody and chord lines add up to the same number of steps;
`c64demo validate` reports bad notes and chords with the offending token.
