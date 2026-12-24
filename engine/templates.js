// templates.js — the deterministic demo generator. No AI involved:
//   makeDemo('halloween', { title, message, greetings, author, seed })  →  a complete demo spec.
// The same arguments always produce the same spec; change the seed for a different "cut"
// (bar colours, speeds, layouts and effect order are all picked from the seed).
// Works in the browser (studio) and in Node (CLI: `c64demo new`).
import { rnd } from './core.js';
import { compileSong, resolveEntry } from './music.js';

const NIGHT = ['black', 'black', 'blue', 'blue', 'lightblue'];
export const THEMES = {
  christmas: {
    about: 'Snow, old town, sleigh ride, fireside, carols. The full works.',
    title: 'MERRY CHRISTMAS', sub: '★ SEASON\'S GREETINGS ★', prg: 'XMAS-DEMO',
    songs: ['deck-the-halls', 'god-rest-ye', 'carol-of-the-bells', 'we-wish-you'],
    ramps: ['red', 'green', 'gold'], logo: ['gold', 'green'], sky: NIGHT, stars: true, moon: {},
    ground: { color: 'white', shade: 'lightgrey' }, town: {}, walkers: 'winter',
    particles: { shape: 'snow', count: 150, colors: ['white', 'lightgrey', 'grey'] },
    flyer: null, bobs: ['gift', 'bell', 'star', 'cane'], plasma: 'xmas', roto: { texture: 'candy', colors: ['red', 'red', 'white', 'white', 'green', 'green', 'white', 'white'] }, wire: 'gift',
    caption: 'OLD TOWN - CHRISTMAS EVE', finale: ['MERRY CHRISTMAS', '& A HAPPY NEW YEAR'],
    scroll: [
      'HO HO HO!   WELCOME TO THE CHRISTMAS DEMO ...   SIXTEEN COLOURS, THREE VOICES, ONE VERY JOLLY RASTER BEAM ...   FORTY YEARS ON AND THE OLD BREADBOX STILL KNOWS HOW TO THROW A PARTY ...   GRAB SOME EGGNOG, TURN UP THE VOLUME AND LET IT SNOW!   ',
      'THE SHOPS ARE CLOSING, THE LAMPS ARE LIT AND THE WHOLE TOWN IS OUT FOR A STROLL ...   LISTEN - YOU CAN HEAR THE CAROLLERS FROM THE CHURCH SQUARE ...   GOD REST YE MERRY, GENTLEMEN, LET NOTHING YOU DISMAY ...   ',
      'AND NOW FOR THE OBLIGATORY DEMO PART!   PLASMA ... SPIRALS ... VECTORS ... ROTOZOOM ... ALL HAND-WRAPPED AND TIED WITH A BOW ...   ',
      'THAT\'S ALL FOLKS!   CODE, PIXELS AND MUSIC ARRANGEMENT MADE WITH THE C64 DEMO MAKER ...   PRESS SPACE TO PAUSE, ARROWS TO SKIP ...   THE DEMO LOOPS FOREVER - JUST LIKE CHRISTMAS LEFTOVERS ...   SEE YOU NEXT YEAR!   ',
    ],
    greets: ['SANTA', 'RUDOLPH', 'THE ELVES', 'FROSTY', 'ALL SCENERS OLD AND NEW', 'EVERYONE STILL LOADING FROM TAPE', 'YOU'],
  },
  halloween: {
    about: 'Purple dusk, creaky town, witches, ghosts and pumpkins.',
    title: 'HAPPY HALLOWEEN', sub: '- TRICK OR TREAT -', prg: 'SPOOKY',
    songs: ['mountain-king', 'crypt-crawl', { song: 'mountain-king', id: 'king-turbo', bpm: 172 }, { song: 'crypt-crawl', id: 'crypt-finale', bpm: 132, repeat: 2 }],
    ramps: ['pumpkin', 'purple', 'slime'], logo: ['gold', 'green'], sky: ['black', 'black', 'purple', 'purple', 'orange'], stars: true, moon: { r: 22, glow: 'purple' },
    ground: { color: 'brown', shade: 'black' }, town: { snow: false, lit: 'orange', colors: ['darkgrey', 'brown', 'purple', 'grey'], roofs: ['black', 'darkgrey', 'brown'], windows: 0.35 }, walkers: 'spooky',
    particles: { shape: 'leaves', count: 40, colors: ['orange', 'yellow', 'red', 'brown'], wind: 1.2, speed: 0.7 }, particles2: { shape: 'bat', count: 7, speed: 0.25, wind: 2.2, sway: 18, y1: 110 },
    flyer: { sprite: 'witch', y: 46, dir: 'left', period: 11 }, bobs: ['pumpkin', 'ghost', 'bat'], plasma: 'pumpkin', roto: { texture: 'pumpkin', colors: ['black'] }, wire: 'octa',
    caption: 'MIDNIGHT ON ELM STREET', finale: ['HAPPY HALLOWEEN', 'STAY SPOOKY'],
    scroll: [
      'BOO!   WELCOME, FOOLISH MORTAL, TO THE HALLOWEEN DEMO ...   IT IS DARK ... IT IS LATE ... AND SOMETHING IS SCRATCHING INSIDE THE DISK DRIVE ...   ',
      'THE WHOLE NEIGHBOURHOOD IS OUT TRICK-OR-TREATING ...   WITCHES, GHOSTS AND ONE OR TWO PUMPKIN HEADS ...   KEEP YOUR CANDY CLOSE!   ',
      'THE DEMO PART RISES FROM THE CRYPT ...   CURSED PLASMA ... HAUNTED VECTORS ... ROTO-PUMPKINS ...   ',
      'YOU SURVIVED!   MADE WITH THE C64 DEMO MAKER ...   THE DEMO LOOPS FOREVER - THERE IS NO ESCAPE ...   ',
    ],
    greets: ['THE WITCH NEXT DOOR', 'COUNT DISKULA', 'ALL GHOSTS IN THE MACHINE', 'THE MONSTER UNDER THE BED', 'YOU'],
  },
  newyear: {
    about: 'City lights, fireworks, confetti and Auld Lang Syne.',
    title: 'HAPPY NEW YEAR', sub: '3 .. 2 .. 1 ..', prg: 'NEWYEAR',
    songs: ['raster-rider', 'auld-lang-syne', { song: 'raster-rider', id: 'rider-2', transpose: 2, repeat: 2 }, { song: 'auld-lang-syne', id: 'auld-finale', bpm: 128 }],
    ramps: ['gold', 'blue', 'purple'], logo: ['gold', 'blue'], sky: ['black', 'black', 'blue', 'blue'], stars: true, moon: { crescent: true, r: 12 },
    ground: { color: 'darkgrey', shade: 'black' }, town: { snow: true, maxH: 90, minH: 40, church: 9 }, walkers: 'party',
    particles: { shape: 'confetti', count: 70, colors: 'party', speed: 0.8 }, streetFireworks: true,
    flyer: null, bobs: ['star', 'bell', 'balloon'], plasma: 'party', roto: { texture: 'rings', colors: ['blue', 'lightblue', 'cyan', 'white', 'cyan', 'lightblue'] }, wire: 'star',
    caption: 'DOWNTOWN - ONE MINUTE TO MIDNIGHT', finale: ['HAPPY NEW YEAR', 'CHEERS!'],
    scroll: [
      'TEN ... NINE ... EIGHT ...   WELCOME TO THE NEW YEAR DEMO ...   OUT WITH THE OLD BYTES, IN WITH THE NEW ...   ',
      'THE WHOLE CITY IS OUT TONIGHT ...   PARTY HATS ON, CHAMPAGNE READY ...   SHOULD AULD ACQUAINTANCE BE FORGOT ...   ',
      'NEW YEAR, SAME GLORIOUS SIXTEEN COLOURS ...   HERE COMES THE DEMO PART ...   ',
      'HAPPY NEW YEAR!   MADE WITH THE C64 DEMO MAKER ...   MAY ALL YOUR LOADS BE ERROR FREE ...   ',
    ],
    greets: ['FATHER TIME', 'EVERYONE WHO STAYED UP', 'EVERYONE WHO FELL ASLEEP', 'ALL RESOLUTION BREAKERS', 'YOU'],
  },
  valentine: {
    about: 'Pink sunset, floating hearts and Greensleeves.',
    title: 'BE MY VALENTINE', sub: '♥ ♥ ♥', prg: 'LOVE',
    songs: ['raster-rider', 'greensleeves', { song: 'raster-rider', id: 'rider-2', transpose: -3, repeat: 2 }, { song: 'greensleeves', id: 'green-finale', bpm: 150 }],
    ramps: ['love', 'red', 'purple'], logo: ['gold', 'grey'], sky: ['purple', 'purple', 'lightred', 'lightred', 'yellow'], stars: false, moon: null,
    ground: { color: 'green', shade: 'darkgrey' }, town: { snow: false, colors: ['lightred', 'white', 'lightgrey', 'yellow', 'cyan'], roofs: ['red', 'brown'], church: 0 }, walkers: 'plain',
    particles: { shape: 'heart', count: 22, dir: 'up', speed: 0.5, sway: 10, wind: 0 },
    flyer: null, bobs: ['heart', 'gift', 'balloon'], plasma: 'love', roto: { texture: 'heart', colors: ['white'] }, wire: 'octa',
    caption: 'A WALK IN THE PARK', finale: ['BE MINE', '♥ WITH LOVE ♥'],
    scroll: [
      'ROSES ARE RED, VIOLETS ARE BLUE, SIXTEEN COLOURS, ALL FOR YOU ...   WELCOME TO THE VALENTINE DEMO ...   ',
      'ALAS MY LOVE YOU DO ME WRONG, TO CAST ME OFF DISCOURTEOUSLY ...   A SUNSET STROLL FOR TWO ...   ',
      'MY HEART GOES BLIP-BLIP-BLIP AT 50 FRAMES PER SECOND ...   ',
      'WITH LOVE ...   MADE WITH THE C64 DEMO MAKER ...   XOXO   ',
    ],
    greets: ['CUPID', 'ALL LOVEBIRDS', 'SECRET ADMIRERS', 'YOU, ESPECIALLY YOU'],
  },
  birthday: {
    about: 'Balloons, cake, confetti and a certain birthday song.',
    title: 'HAPPY BIRTHDAY', sub: 'MAKE A WISH!', prg: 'BIRTHDAY',
    songs: ['happy-birthday', 'raster-rider', { song: 'raster-rider', id: 'rider-2', transpose: 3, repeat: 2 }, { song: 'happy-birthday', id: 'bday-finale', bpm: 138, repeat: 3 }],
    ramps: ['party', 'gold', 'blue'], logo: ['gold', 'blue'], sky: ['lightblue', 'lightblue', 'cyan', 'cyan', 'white'], stars: false, moon: null,
    ground: { color: 'green', shade: 'lightgreen' }, town: { snow: false, colors: ['yellow', 'lightred', 'white', 'cyan', 'orange'], roofs: ['red', 'brown', 'blue'], church: 0, lamps: false, smoke: false }, walkers: 'party',
    particles: { shape: 'balloon', count: 14, dir: 'up', speed: 0.5, sway: 8, wind: 0.2 }, particles2: { shape: 'confetti', count: 60, colors: 'party' },
    flyer: null, bobs: ['cake', 'balloon', 'gift'], plasma: 'party', roto: { texture: 'checker', colors: ['purple', 'yellow', 'cyan', 'lightred'] }, wire: 'gift',
    caption: 'THE WHOLE STREET IS INVITED', finale: ['HAPPY BIRTHDAY', 'HIP HIP HOORAY!'],
    scroll: [
      'SURPRISE!   WELCOME TO THE BIRTHDAY DEMO ...   ANOTHER TRIP AROUND THE SUN, ANOTHER BYTE OF CAKE ...   ',
      'EVERYBODY IS COMING TO THE PARTY ...   BRING BALLOONS!   ',
      'BLOW OUT THE CANDLES AND WATCH THE DEMO PART ...   ',
      'MANY HAPPY RETURNS!   MADE WITH THE C64 DEMO MAKER ...   ',
    ],
    greets: ['THE BIRTHDAY STAR', 'THE CAKE', 'WHOEVER BROUGHT THE CAKE', 'ALL PARTY GUESTS'],
  },
  july4: {
    about: 'Stars, stripes, marching snare and a sky full of fireworks.',
    title: 'HAPPY 4TH OF JULY', sub: '★ ★ ★ ★ ★', prg: 'FIREWORKS',
    songs: ['yankee-doodle', 'raster-rider', { song: 'raster-rider', id: 'rider-2', transpose: 5, repeat: 2 }, { song: 'yankee-doodle', id: 'yankee-finale', bpm: 152 }],
    ramps: ['red', 'grey', 'blue'], logo: ['grey', 'blue'], sky: ['black', 'black', 'blue', 'blue'], stars: true, moon: {},
    ground: { color: 'green', shade: 'black' }, town: { snow: false, church: 0 }, walkers: 'plain',
    particles: { shape: 'confetti', count: 50, colors: ['red', 'white', 'lightblue'] }, streetFireworks: true, fireworks: ['red', 'white', 'lightblue'],
    flyer: null, bobs: ['flag', 'star'], plasma: 'usa', roto: { texture: 'checker', colors: ['red', 'white', 'blue', 'white'] }, wire: 'star',
    caption: 'MAIN STREET PARADE', finale: ['HAPPY 4TH OF JULY', '★ ★ ★'],
    scroll: [
      'WELCOME TO THE INDEPENDENCE DAY DEMO ...   HOT DOGS, MARCHING BANDS AND 64 KILOBYTES OF FREEDOM ...   ',
      'THE PARADE IS COMING DOWN MAIN STREET ...   ',
      'BOMBS BURSTING IN AIR - WELL, PIXELS ANYWAY ...   HERE IS THE DEMO PART ...   ',
      'HAPPY FOURTH!   MADE WITH THE C64 DEMO MAKER ...   ',
    ],
    greets: ['UNCLE SAM', 'THE MARCHING BAND', 'THE GRILL MASTER', 'YOU'],
  },
};

const songId = (e) => (typeof e === 'string' ? e : e.id || e.song);
const songDur = (e) => compileSong(resolveEntry(e).song).dur;
const round1 = (n) => Math.round(n * 10) / 10;
function fitTitle(title) {
  const words = String(title).toUpperCase().split(/\s+/).filter(Boolean), lines = [];
  for (const w of words) { const last = lines[lines.length - 1]; if (last !== undefined && (last + ' ' + w).length <= 10) lines[lines.length - 1] = last + ' ' + w; else lines.push(w); }
  const maxLen = Math.max(...lines.map((l) => [...l].length));
  return { lines: lines.slice(0, 3), scale: Math.max(1, Math.min(5, Math.floor(39 / maxLen), lines.length > 2 ? 3 : 4)) };
}

export function makeDemo(holiday = 'christmas', opts = {}) {
  const th = THEMES[holiday];
  if (!th) throw new Error(`unknown holiday "${holiday}". Available: ${Object.keys(THEMES).join(', ')}`);
  const seed = Number.isInteger(opts.seed) ? opts.seed : 1986, title = (opts.title || th.title).toUpperCase(), author = opts.author || 'ANONYMOUS';
  const R = (n) => rnd(seed, n, 77), pick = (n, list) => list[Math.floor(R(n) * list.length)], rot = (n, list) => { const k = Math.floor(R(n) * list.length); return [...list.slice(k), ...list.slice(0, k)]; };
  const msg = opts.message ? String(opts.message).toUpperCase() + '   ...   ' : '';
  const greets = (opts.greetings && opts.greetings.length ? opts.greetings : th.greets).map((g) => String(g).toUpperCase());
  const [sTitle, sStreet, sDemo, sFinale] = th.songs, ramps = rot(1, th.ramps), fit = fitTitle(title), BOOT = 7;
  const xmas = holiday === 'christmas';
  const playlist = [{ rest: BOOT }, sTitle, sStreet, ...(xmas ? ['jingle-bells', 'silent-night'] : []), sDemo, sFinale];
  const P = (extra = {}) => ({ fx: 'particles', ...th.particles, ...extra });
  const skyLayers = (horizon, o = {}) => [
    { fx: 'sky', colors: o.sky || th.sky, y1: horizon },
    ...(th.stars || o.night ? [{ fx: 'stars', count: 50 + Math.floor(R(2) * 40), y1: horizon - 40 }] : []),
    ...(th.moon && !o.noMoon ? [{ fx: 'moon', x: 40 + Math.floor(R(3) * 240), y: 34 + Math.floor(R(4) * 16), sky: 'black', ...th.moon }] : []),
  ];
  const band = (text, o = {}) => [{ fx: 'fill', color: 'black', y0: 187 }, { fx: 'scroller', text, y: 190, color: 'yellow', speed: 1.5, ...o }];

  const scenes = [];
  // 1 ── boot
  scenes.push({
    name: 'boot', duration: BOOT, border: 'lightblue', fadeIn: 0, fadeOut: 6,
    layers: [
      { fx: 'bootScreen', lines: ['', '    **** RETRO 64 DEMO SYSTEM V2 ****', '', ' 64K RAM SYSTEM  38911 BYTES OF CHEER', '', 'READY.', `>LOAD"${th.prg}",8,1`, '', `SEARCHING FOR ${th.prg}`, 'LOADING', 'READY.', '>RUN'] },
      { fx: 'borderFx', mode: 'loading', from: 3.6, to: 5.4 },
    ],
  });
  // 2 ── title
  const lh = 8 * fit.scale + 6, ty = 20 + (fit.lines.length === 1 ? 18 : 0);
  scenes.push({
    name: 'title', duration: `song:${songId(sTitle)}`,
    layers: [
      { fx: 'starfield', mode: pick(5, ['left', 'right', 'warp']), speed: 1 + R(6) },
      { fx: 'rasterbars', count: 4 + Math.floor(R(7) * 4), ramps, amp: 70 + Math.floor(R(8) * 40), speed: round1(0.03 + R(9) * 0.03), spread: round1(0.35 + R(10) * 0.4), target: 'both' },
      P({ count: Math.min(60, th.particles.count || 60) }),
      ...fit.lines.map((ln, i) => ({ fx: 'text', text: ln, y: ty + i * lh, scale: fit.scale, ramp: th.logo[i % th.logo.length], shadow: 'black', swing: 6, bounce: 4 })),
      { fx: 'text', text: (opts.subtitle || th.sub).toUpperCase(), y: ty + fit.lines.length * lh + 4, ramp: 'rainbow', cycle: 0.3, shadow: 'black', wobble: 1 },
      { fx: 'equalizer', y: 172, h: 36 },
      { fx: 'scroller', text: msg + th.scroll[0], y: 180, scale: 2, ramp: 'ice', speed: 3, wave: 3, bg: 'black' },
    ],
  });
  // 3 ── street
  const far = { fx: 'town', y: 160, speed: 0.12, slot: 26, minH: 30, maxH: 64, silhouette: true, color: th.sky[0] === 'black' ? 'darkgrey' : 'purple', seed: 2, church: 5, ...(th.town.lit ? { lit: th.town.lit } : {}) };
  scenes.push({
    name: 'street', duration: `song:${songId(sStreet)}`,
    layers: [
      ...skyLayers(168), far,
      ...(th.streetFireworks ? [{ fx: 'fireworks', period: 45, y1: 80, launchY: 120, ...(th.fireworks ? { colors: th.fireworks } : {}) }] : []),
      ...(th.flyer ? [{ fx: 'flyer', ...th.flyer }] : []),
      { fx: 'town', y: 168, speed: 0.35, ...th.town },
      { fx: 'ground', y: 168, bottom: 187, amp: 0, ...th.ground },
      { fx: 'walkers', count: 9 + Math.floor(R(11) * 4), y: 180, spread: 5, style: th.walkers },
      P(), ...(th.particles2 ? [{ fx: 'particles', ...th.particles2 }] : []),
      { fx: 'text', text: th.caption, y: 8, color: 'white', shadow: 'black', type: 14, from: 1, to: 9 },
      ...band(th.scroll[1]),
    ],
  });
  if (xmas) {
    // ── sleigh ride
    scenes.push({
      name: 'sleigh-ride', duration: 'song:jingle-bells',
      layers: [
        { fx: 'sky', colors: NIGHT, y1: 150 }, { fx: 'stars', count: 70, y1: 110 },
        { fx: 'moon', x: 248, y: 56, r: 24, glow: 'blue' },
        { fx: 'ground', y: 138, amp: 12, wavelength: 170, speed: 0.15, color: 'lightgrey', shade: 'grey', seed: 1 },
        { fx: 'trees', y: 150, spacing: 26, minH: 14, maxH: 26, speed: 0.4, seed: 1 },
        { fx: 'flyer', sprite: 'sleigh', y: 62, amp: 16, period: 10 },
        { fx: 'ground', y: 162, amp: 5, wavelength: 120, speed: 1.2 },
        { fx: 'trees', y: 186, spacing: 74, minH: 44, maxH: 78, speed: 1.6, lights: true, seed: 2 },
        P({ count: 170, wind: -2.2, speed: 1.2 }),
        { fx: 'scroller', text: 'DASHING THROUGH THE SNOW ...   ON DONNER, ON BLITZEN - NEXT STOP: EVERY CHIMNEY IN TOWN!   JINGLE BELLS, JINGLE BELLS, JINGLE ALL THE WAY ...   OH WHAT FUN IT IS TO RIDE ON A ONE-MEGAHERTZ OPEN SLEIGH!   ', y: 5, scale: 2, ramp: 'gold', speed: 3 },
      ],
    });
    // ── fireside
    scenes.push({
      name: 'fireside', duration: 'song:silent-night', fadeIn: 30, fadeOut: 30,
      layers: [
        { fx: 'room', floorY: 172 },
        { fx: 'window', x: 150, y: 34, w: 56, h: 56 },
        { fx: 'fireplace', x: 22, y: 172, w: 108, h: 90 },
        { fx: 'bigTree', x: 256, y: 186, h: 150 },
        { fx: 'train', y: 196, speed: 0.7, cars: 3, period: 14 },
        { fx: 'text', text: 'SILENT NIGHT', y: 6, scale: 2, ramp: 'ice', shadow: 'black', swing: 3 },
        { fx: 'text', text: ['ALL IS', 'CALM', 'ALL IS', 'BRIGHT'], x: 146, y: 100, color: 'yellow', shadow: 'black', type: 4, from: 8, to: 30 },
        { fx: 'text', text: ['SLEEP IN', 'HEAVENLY', 'PEACE'], x: 146, y: 104, color: 'white', shadow: 'black', type: 4, from: 31 },
      ],
    });
  }
  // ── demo part (three sub-parts, cut on thirds of the song)
  const D = songDur(sDemo), a = round1(D / 3), b = round1((2 * D) / 3);
  const greetText = 'GREETINGS FLY OUT TO:   ' + greets.join('  ★  ') + '   ...   ';
  const parts = rot(12, [
    (f, t) => [{ fx: 'plasma', colors: th.plasma, y1: 164, zoom: round1(0.8 + R(13) * 0.8), from: f, to: t }, { fx: 'bobs', sprites: th.bobs, y: 80, ay: 52, from: f, to: t }],
    (f, t) => [{ fx: 'starfield', mode: 'warp', speed: 2, y1: 164, from: f, to: t }, { fx: 'spiralTree', y: 22, h: 132, r: 56, from: f, to: t, ...(xmas ? {} : { star: false, colors: th.plasma }) }, { fx: 'wire3d', shape: th.wire, x: 52, y: 84, size: 26, color: 'white', color2: 'red', from: f, to: t }, { fx: 'wire3d', shape: th.wire, x: 268, y: 84, size: 26, color: 'yellow', color2: 'lightgreen', speed: -1.3, from: f, to: t }],
    (f, t) => [{ fx: 'rotozoom', ...th.roto, y1: 164, from: f, to: t }, { fx: 'wire3d', shape: th.wire, y: 82, size: 48, color: 'white', color2: 'yellow', back: 'black', from: f, to: t }],
  ]);
  scenes.push({
    name: 'demo-part', duration: `song:${songId(sDemo)}`,
    layers: [
      ...parts[0](0, a), ...parts[1](a, b), ...parts[2](b, undefined).map((l) => { const { to, ...rest } = l; return rest; }),
      { fx: 'rasterbars', count: 3, ramps, amp: 110, speed: 0.07, target: 'border' },
      { fx: 'fill', color: 'black', y0: 164 },
      { fx: 'scroller', text: th.scroll[2] + greetText, y: 174, scale: 2, ramp: 'rainbow', cycle: 0.2, speed: 3, wave: 7, waveLen: 90 },
    ],
  });
  // ── finale
  scenes.push({
    name: 'finale', duration: `song:${songId(sFinale)}`, fadeOut: 40,
    layers: [
      ...skyLayers(168, { sky: ['black', 'black', 'blue', 'blue'], night: true, noMoon: true }),
      { fx: 'fireworks', period: 26, y1: 90, launchY: 130, ...(th.fireworks ? { colors: th.fireworks } : {}) },
      { fx: 'town', y: 168, speed: 0, seed: 3, ...th.town },
      { fx: 'ground', y: 168, bottom: 187, amp: 0, ...th.ground },
      ...(xmas ? [{ fx: 'bigTree', x: 160, y: 182, h: 104, snow: true }, { fx: 'snowman', x: 282, y: 184 }] : [{ fx: 'bobs', sprites: th.bobs, count: 6, y: 120, ay: 24, ax: 130, scale: 2 }]),
      { fx: 'carolers', x: 34, y: 184, count: 5, style: th.walkers },
      { fx: 'walkers', count: 4, y: 182, spread: 3, style: th.walkers, dogs: false, seed: 9 },
      P({ count: Math.min(100, th.particles.count || 60) }),
      { fx: 'text', text: (opts.finale || th.finale).map((s) => String(s).toUpperCase()), y: 6, scale: 2, ramp: th.logo[0], shadow: 'black', bounce: 3, lineGap: 5 },
      ...band(th.scroll[3] + `GREETINGS TO ${greets.join(', ')} ...   CODED BY ${author.toUpperCase()} ...   `, { ramp: 'gold' }),
    ],
  });
  return { c64demo: 1, title, author, seed, music: { volume: 0.8, playlist }, scenes };
}
