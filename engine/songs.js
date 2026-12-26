// songs.js — the built-in song book. All tunes are public-domain melodies (or originals written
// for this toolkit), written in a tiny text notation that the music compiler turns into a
// SID-style arrangement (lead + arpeggio chords + bass + noise drums).
//
// Song fields:
//   bpm      quarter notes per minute        step   steps per quarter note (2 = eighth notes)
//   bar      steps per bar                   pickup steps of upbeat before bar 1
//   melody   "NOTE:len NOTE:len ..."  len in steps (default 1), R = rest, | is ignored
//   chords   "Chord:len ..."          len in steps (default = one bar). C, Am, G7, Dm7, Bdim ...
//   style    { lead, arp, bass, drums }   see docs/MUSIC.md
//   repeat   play the whole thing N times
const ost = 'Bb4:2 A4:1 Bb4:1 G4:2 ';
const ostUp = 'D5:2 C5:1 D5:1 Bb4:2 ';
const merry = 'G5:2 G5 G5 F5 Eb5 | D5:2 D5 D5 C5 Bb4 | C5:2 C5 C5 D5 C5 | G4:2 G4 G4 G4:2 | ';
const run = 'D4 E4 F#4 G4 A4 Bb4 C5 D5 C5:2 Bb4:2 ';
const king = 'A3 B3 C4 D4 E4 C4 E4:2 | D#4 B3 D#4:2 D4 Bb3 D4:2 | A3 B3 C4 D4 E4 C4 E4 A4 | G4 E4 C4 E4 G4:4 | ';
const king2 = 'E4 F#4 G#4 A4 B4 G#4 B4:2 | C5 G#4 C5:2 B4 G#4 B4:2 | E4 F#4 G#4 A4 B4 G#4 B4:2 | C5 G#4 C5:2 B4:4 | ';
const up = (m) => m.replace(/([A-G][#b]?)(\d)/g, (_, n, d) => n + (+d + 1));

export const SONGS = {
  'deck-the-halls': {
    title: 'Deck the Halls', bpm: 132, step: 2, bar: 8, repeat: 2,
    melody: `G4:3 F4 E4:2 D4:2 | C4:2 D4:2 E4:2 C4:2 | D4 E4 F4 D4 E4:3 D4 | C4:2 B3:2 C4:4 |
             G4:3 F4 E4:2 D4:2 | C4:2 D4:2 E4:2 C4:2 | D4 E4 F4 D4 E4:3 D4 | C4:2 B3:2 C4:4 |
             D4:3 E4 F4:2 D4:2 | E4:3 F4 G4:2 D4:2 | E4 F4 G4:2 A4 B4 C5:2 | B4:2 A4:2 G4:4 |
             G4:3 F4 E4:2 D4:2 | C4:2 D4:2 E4:2 C4:2 | A4 A4 A4 A4 G4:3 F4 | E4:2 D4:2 C4:4`,
    chords: 'C C G:4 C:4 C:2 G:2 C:4  C C G:4 C:4 C:2 G:2 C:4  G C:4 G:4 C:4 Am:4 D7:4 G:4  C C F:4 C:4 C:2 G:2 C:4',
    style: { lead: 'pulse', arp: 'on', bass: 'root5', drums: 'four' },
  },
  'jingle-bells': {
    title: 'Jingle Bells', bpm: 168, step: 2, bar: 8,
    melody: `G3:2 E4:2 D4:2 C4:2 | G3:6 G3 G3 | G3:2 E4:2 D4:2 C4:2 | A3:8 | A3:2 F4:2 E4:2 D4:2 | B3:8 | G4:2 G4:2 F4:2 D4:2 | E4:8 |
             G3:2 E4:2 D4:2 C4:2 | G3:8 | G3:2 E4:2 D4:2 C4:2 | A3:6 A3:2 | A3:2 F4:2 E4:2 D4:2 | G4:2 G4:2 G4:2 G4:2 | A4:2 G4:2 F4:2 D4:2 | C4:4 G4:4 |
             E4:2 E4:2 E4:4 | E4:2 E4:2 E4:4 | E4:2 G4:2 C4:3 D4 | E4:8 | F4:2 F4:2 F4:3 F4 | F4:2 E4:2 E4:2 E4 E4 | E4:2 D4:2 D4:2 E4:2 | D4:4 G4:4 |
             E4:2 E4:2 E4:4 | E4:2 E4:2 E4:4 | E4:2 G4:2 C4:3 D4 | E4:8 | F4:2 F4:2 F4:3 F4 | F4:2 E4:2 E4:2 E4 E4 | G4:2 G4:2 F4:2 D4:2 | C4:8`,
    chords: 'C C C F F G G C  C C C F F C G C  C C C C F C D7 G  C C C C F C G C',
    style: { lead: 'pulse', arp: 'on', bass: 'root5', drums: 'sleigh' },
  },
  'silent-night': {
    title: 'Silent Night', bpm: 104, step: 2, bar: 6,
    melody: `G4:3 A4 G4:2 | E4:6 | G4:3 A4 G4:2 | E4:6 | D5:4 D5:2 | B4:6 | C5:4 C5:2 | G4:6 |
             A4:4 A4:2 | C5:3 B4 A4:2 | G4:3 A4 G4:2 | E4:6 | A4:4 A4:2 | C5:3 B4 A4:2 | G4:3 A4 G4:2 | E4:6 |
             D5:4 D5:2 | F5:3 D5 B4:2 | C5:6 | E5:6 | C5:3 G4 E4:2 | G4:3 F4 D4:2 | C4:6 | R:6`,
    chords: 'C C C C G G C C F F C C F F C C G G C C C G C C',
    style: { lead: 'triangle', arp: 'offbeat', bass: 'waltz', drums: 'none' },
  },
  'god-rest-ye': {
    title: 'God Rest Ye Merry, Gentlemen', bpm: 126, step: 2, bar: 8, pickup: 2, repeat: 2,
    melody: `E4:2 | E4:2 B4:2 B4:2 A4:2 | G4:2 F#4:2 E4:2 D4:2 | E4:2 F#4:2 G4:2 A4:2 | B4:6 E4:2 |
             E4:2 B4:2 B4:2 A4:2 | G4:2 F#4:2 E4:2 D4:2 | E4:2 F#4:2 G4:2 A4:2 | B4:6 B4:2 |
             C5:2 A4:2 B4:2 C5:2 | D5:2 E5:2 B4:2 A4:2 | G4:2 E4:2 F#4:2 G4:2 | A4:4 G4:2 A4:2 |
             B4:4 C5:2 B4:2 | B4:2 A4:2 G4:2 F#4:2 | E4:4 G4 F#4 E4:2 | A4:4 G4:2 A4:2 |
             B4:2 C5:2 D5:2 E5:2 | B4:2 A4:2 G4:2 F#4:2 | E4:6`,
    chords: 'Em:2 Em Em:4 D:4 Em:4 Am:4 B7  Em Em:4 D:4 Em:4 Am:4 B7  Am G:4 Em:4 Em D  Em D:4 B7:4 Em D  G:4 D:4 Em:4 B7:4 Em:6',
    style: { lead: 'pulse', arp: 'on', bass: 'root5', drums: 'four' },
  },
  'carol-of-the-bells': {
    title: 'Carol of the Bells', bpm: 164, step: 2, bar: 6,
    melody: ost.repeat(8) + ostUp.repeat(4) + merry.repeat(2) + run.repeat(2) + ost.repeat(8) + ostUp.repeat(4) + 'G4:6',
    chords: 'Gm Gm Gm Gm Gm F Eb Dm  Gm F Eb Dm  Cm Gm Cm Gm Cm Gm Cm Gm  D D7:4 Gm:2 D D7:4 Gm:2  Gm Gm Gm Gm Gm F Eb Dm  Gm F Eb Dm Gm',
    style: { lead: 'pulse', arp: 'offbeat', bass: 'drive', drums: 'waltz' },
  },
  'we-wish-you': {
    title: 'We Wish You a Merry Christmas', bpm: 150, step: 2, bar: 6, pickup: 2, repeat: 2,
    melody: `D4:2 | G4:2 G4 A4 G4 F#4 | E4:2 E4:2 E4:2 | A4:2 A4 B4 A4 G4 | F#4:2 D4:2 D4:2 | B4:2 B4 C5 B4 A4 | G4:2 E4:2 D4 D4 | E4:2 A4:2 F#4:2 | G4:4
             D4:2 | G4:2 G4:2 G4:2 | F#4:4 F#4:2 | G4:2 F#4:2 E4:2 | D4:4 A4:2 | B4:2 A4:2 G4:2 | D5:2 D4:2 D4 D4 | E4:2 A4:2 F#4:2 | G4:4`,
    chords: 'G:2 G C A D B Em C:2 D:4 G:4  G:2 G D Em D G D C:2 D:4 G:4',
    style: { lead: 'pulse', arp: 'offbeat', bass: 'waltz', drums: 'waltz' },
  },
  greensleeves: {
    title: 'Greensleeves', bpm: 132, step: 2, bar: 6, pickup: 2,
    melody: `A4:2 | C5:4 D5:2 | E5:3 F5 E5:2 | D5:4 B4:2 | G4:3 A4 B4:2 | C5:4 A4:2 | A4:3 G#4 A4:2 | B4:4 G#4:2 | E4:4 A4:2 |
             C5:4 D5:2 | E5:3 F5 E5:2 | D5:4 B4:2 | G4:3 A4 B4:2 | C5:3 B4 A4:2 | G#4:3 F#4 G#4:2 | A4:6 | A4:6 |
             G5:6 | G5:3 F#5 E5:2 | D5:4 B4:2 | G4:3 A4 B4:2 | C5:4 A4:2 | A4:3 G#4 A4:2 | B4:4 G#4:2 | E4:6 |
             G5:6 | G5:3 F#5 E5:2 | D5:4 B4:2 | G4:3 A4 B4:2 | C5:3 B4 A4:2 | G#4:3 F#4 G#4:2 | A4:6 | A4:6`,
    chords: 'Am:2 Am Am G G Am Am E E  Am Am G G Am E Am Am  C C G G Am Am E E  C C G G Am E Am Am',
    style: { lead: 'triangle', arp: 'offbeat', bass: 'waltz', drums: 'none' },
  },
  'auld-lang-syne': {
    title: 'Auld Lang Syne', bpm: 112, step: 2, bar: 8, pickup: 2,
    melody: `G3:2 | C4:3 C4 C4:2 E4:2 | D4:3 C4 D4:2 E4:2 | C4:3 C4 E4:2 G4:2 | A4:6 A4:2 | G4:3 E4 E4:2 C4:2 | D4:3 C4 D4:2 E4:2 | C4:3 A3 A3:2 G3:2 | C4:6 A4:2 |
             G4:3 E4 E4:2 C4:2 | D4:3 C4 D4:2 A4:2 | G4:3 E4 E4:2 G4:2 | A4:6 C5:2 | G4:3 E4 E4:2 C4:2 | D4:3 C4 D4:2 E4:2 | C4:3 A3 A3:2 G3:2 | C4:6`,
    chords: 'C:2 C G C F C G F:6 G:2 C  C G C F C G F:6 G:2 C:6',
    style: { lead: 'pulse', arp: 'on', bass: 'root5', drums: 'four' },
  },
  'mountain-king': {
    title: 'In the Hall of the Mountain King', bpm: 138, step: 2, bar: 8,
    melody: king.repeat(2) + king2.repeat(2) + up(king).repeat(2),
    chords: 'Am B7:4 Bb:4 Am C  Am B7:4 Bb:4 Am C  E E E E E E E E  Am B7:4 Bb:4 Am C  Am B7:4 Bb:4 Am C',
    style: { lead: 'saw', arp: 'offbeat', bass: 'drive', drums: 'march' },
  },
  'happy-birthday': {
    title: 'Happy Birthday to You', bpm: 120, step: 2, bar: 6, pickup: 2, repeat: 2,
    melody: `G4:1.5 G4:0.5 | A4:2 G4:2 C5:2 | B4:4 G4:1.5 G4:0.5 | A4:2 G4:2 D5:2 | C5:4 G4:1.5 G4:0.5 | G5:2 E5:2 C5:2 | B4:2 A4:2 F5:1.5 F5:0.5 | E5:2 C5:2 D5:2 | C5:4`,
    chords: 'C:2 C G G C C F C:4 G:2 C:4',
    style: { lead: 'pulse', arp: 'offbeat', bass: 'waltz', drums: 'waltz' },
  },
  'yankee-doodle': {
    title: 'Yankee Doodle', bpm: 138, step: 2, bar: 8, repeat: 2,
    melody: `C4:2 C4:2 D4:2 E4:2 | C4:2 E4:2 D4:2 G3:2 | C4:2 C4:2 D4:2 E4:2 | C4:4 B3:4 | C4:2 C4:2 D4:2 E4:2 | F4:2 E4:2 D4:2 C4:2 | B3:2 G3:2 A3:2 B3:2 | C4:4 C4:4 |
             A3:3 B3 A3:2 G3:2 | A3:2 B3:2 C4:4 | G3:3 A3 G3:2 F3:2 | E3:4 G3:4 | A3:3 B3 A3:2 G3:2 | A3:2 B3:2 C4:2 A3:2 | G3:2 C4:2 B3:2 D4:2 | C4:4 C4:4`,
    chords: 'C C:4 G:4 C C:4 G:4 C F G C  F F:4 C:4 C C:4 G:4 F F:4 C:4 C:4 G:4 C',
    transpose: 12,
    style: { lead: 'pulse', arp: 'on', bass: 'root5', drums: 'march' },
  },
  // ── originals written for this toolkit (free to reuse) ──
  'crypt-crawl': {
    title: 'Crypt Crawl', bpm: 116, step: 2, bar: 8, repeat: 3,
    melody: `D4:2 F4:2 A4:2 G#4:2 | A4:2 F4:2 D4:4 | D4:2 F4:2 A4:2 Bb4:2 | A4:6 R:2 | C5:2 Bb4:2 A4:2 G4:2 | F4:2 E4:2 D4:4 | E4:2 F4:2 E4:2 C#4:2 | D4:8`,
    chords: 'Dm Dm Dm Dm Gm Dm A Dm',
    style: { lead: 'saw', arp: 'offbeat', bass: 'drive', drums: 'four' },
  },
  'raster-rider': {
    title: 'Raster Rider', bpm: 140, step: 2, bar: 8, repeat: 3,
    melody: `A4 C5 E5 C5 A4 C5 E5 C5 | G4 B4 D5 B4 G4 B4 D5 B4 | F4 A4 C5 A4 F4 A4 C5 A4 | E4 G#4 B4 G#4 E5:2 D5:2 |
             A4:3 C5:3 E5:2 | D5:3 B4:3 G4:2 | C5:3 A4:3 F4:2 | E4:4 G#4:2 B4:2 |
             A5:2 G5 E5 R E5 G5:2 | D5:2 B4 G4 R G4 B4:2 | C5:2 A4 F4 R F4 A4:2 | B4:2 G#4:2 E4:2 E5:2`,
    chords: 'Am G F E Am G F E Am G F E',
    style: { lead: 'pulse', arp: 'on', bass: 'drive', drums: 'four' },
  },
};
