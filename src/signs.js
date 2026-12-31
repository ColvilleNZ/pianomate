/* The signs on a page of music: what they look like, what they are called, how they sound, and a quiz. */

/* A small pen for drawing music. sp is the gap between stave lines. dia counts white notes: middle C is 28, F at the top of the treble stave is 38. */
function pen(sp) {
  const r = v => Math.round(v * 10) / 10;
  const P = {
    g: (g, x, y, k = 1) => `<path d="${GLYPHS[g].d}" transform="translate(${r(x)} ${r(y)}) scale(${(sp / 250 * k).toFixed(4)} ${(-sp / 250 * k).toFixed(4)})"/>`,
    w: (g, k = 1) => GLYPHS[g].w * sp / 250 * k,
    mid: (g, x, y, k = 1) => P.g(g, x - P.w(g, k) / 2, y, k),
    lines: (x0, x1, top) => [0, 1, 2, 3, 4].map(i => `<path class="ln" d="M${r(x0)} ${r(top + i * sp)}H${r(x1)}"/>`).join(''),
    bar: (x, top, w = 1.3, h = 4) => `<path class="bl" style="stroke-width:${w}" d="M${r(x)} ${r(top)}v${r(h * sp)}"/>`,
    y: (dia, top, ref = 38) => top + (ref - dia) * sp / 2,
    /* kind: w h q e s. up: stem direction, worked out when left out */
    note({ x, dia, top, ref = 38, kind = 'q', acc = 0, dot = false, up = dia < ref - 4, cls = '', noStem = false, noFlag = false, end = null }) {
      const y = P.y(dia, top, ref), rx = .8 * sp, ry = .6 * sp, open = kind === 'w' || kind === 'h'; let s = '';
      for (let d = ref + 2; d <= dia; d += 2) s += `<path class="ln" d="M${r(x - 1.25 * sp)} ${r(P.y(d, top, ref))}h${r(2.5 * sp)}"/>`;
      for (let d = ref - 10; d >= dia; d -= 2) s += `<path class="ln" d="M${r(x - 1.25 * sp)} ${r(P.y(d, top, ref))}h${r(2.5 * sp)}"/>`;
      const sx = up ? x + rx * .94 : x - rx * .94, e = end ?? y + (up ? -3.4 : 3.4) * sp;
      if (kind !== 'w' && !noStem) s += `<path class="stem" style="stroke-width:${r(.13 * sp)}" d="M${r(sx)} ${r(y)}V${r(e)}"/>`;
      if ((kind === 'e' || kind === 's') && !noFlag) s += P.g((kind === 'e' ? 'f8' : 'f16') + (up ? 'u' : 'd'), sx - .06 * sp, e);
      if (acc) s += P.g(acc === 1 ? 'sharp' : acc === -1 ? 'flat' : 'nat', x - rx - 1.3 * sp, y);
      if (dot) s += `<circle cx="${r(x + rx + .55 * sp)}" cy="${r(y - ((ref - dia) % 2 === 0 ? sp / 2 : 0))}" r="${r(.2 * sp)}"/>`;
      return `<g class="nt ${cls}${open ? ' open' : ''}">${s}<ellipse class="hd" cx="${r(x)}" cy="${r(y)}" rx="${r(kind === 'w' ? rx * 1.15 : rx)}" ry="${r(ry)}" transform="rotate(${kind === 'w' ? 0 : -14} ${r(x)} ${r(y)})"/></g>`;
    },
    text: (x, y, t, o = '') => `<text x="${r(x)}" y="${r(y)}" ${o}>${t}</text>`,
    curve: (x1, x2, y, b) => `<path d="M${r(x1)} ${r(y)}Q${r((x1 + x2) / 2)} ${r(y + b * 1.35)} ${r(x2)} ${r(y)}Q${r((x1 + x2) / 2)} ${r(y + b)} ${r(x1)} ${r(y)}z"/>`,
  };
  return P;
}
const SP = pen(10), ST = 34;                                             /* sign pictures: gap 10, stave starts 34 down */
const sigArt = (f, w = 150, h = 112) => `<svg class="score sign" viewBox="0 0 ${w} ${h}" aria-hidden="true">${f(w)}</svg>`;
const onStave = (f, w) => sigArt(W => SP.lines(3, W - 3, ST) + f(W), w);
const nt = (x, dia, kind, o = {}) => SP.note({ x, dia, kind, top: ST, ...o });
const beam = (x1, x2, y, n = 1) => Array.from({ length: n }, (_, i) => `<path d="M${x1} ${y + i * 7.5}H${x2}v5H${x1}z"/>`).join('');
const pair = (x1, x2, a, b, n = 1) => { const e = Math.min(SP.y(a, ST), SP.y(b, ST)) - 32; return nt(x1, a, 'e', { noFlag: true, up: true, end: e }) + nt(x2, b, 'e', { noFlag: true, up: true, end: e }) + beam(x1 + 7, x2 + 8.100, e, n); };
const word = (t, sub = '') => sigArt(w => SP.text(w / 2, 58, t, `class="wd" text-anchor="middle" font-size="${t.length > 11 ? 21 : 27}"`) + (sub ? SP.text(w / 2, 86, sub, 'class="ws" text-anchor="middle" font-size="15"') : ''), 170);
const dyn = s => onStave(w => { let x = w / 2 - [...s].reduce((a, c) => a + SP.w('d' + c), 0) / 2, o = ''; for (const c of s) { o += SP.g('d' + c, x, 101); x += SP.w('d' + c); } return nt(w * .3, 32, 'q') + nt(w * .55, 33, 'q') + nt(w * .8, 34, 'q', { up: true }) + o; });
const hair = up => onStave(w => nt(30, 31, 'q') + nt(62, 32, 'q') + nt(94, 33, 'q') + nt(126, 32, 'q') + `<path class="hp" d="${up ? 'M130 88L22 95L130 102' : 'M22 88L130 95L22 102'}"/>`);
const timeSig = (a, b) => onStave(w => SP.g('gclef', 14, ST + 30) + SP.mid('d' + a, w - 48, ST + 10) + SP.mid('d' + b, w - 48, ST + 30));
const rest = g => onStave(w => SP.mid(g, w / 2, ST + (g === 'r4' ? 10 : 20)));

/* sounds: [note, start, length, loudness] in seconds */
const run = (ns, step, len, v) => ns.map((m, i) => [m, i * step, len ?? step * .95, typeof v === 'function' ? v(i / (ns.length - 1)) : v ?? .55]);
const beats = n => [[67, 0, n * .6, .6]], five = [60, 62, 64, 65, 67], TUNE = [64, 64, 65, 67, 67, 65, 64, 62];
const loud = v => run(TUNE.slice(0, 4), .42, null, v), speed = bpm => run(TUNE.slice(0, bpm > 100 ? 8 : 4), 60 / bpm);
const slide = f => { let t = 0; return TUNE.map((m, i) => { const d = f(i / 7), o = [m, t, d * .95, .55]; t += d; return o; }); };
/* clicks: 2 first beat, 1 beat */
const count = (n, d = .5) => ({ clicks: Array.from({ length: n * 2 }, (_, i) => [i % n ? 1 : 2, i * d]) }), six = { clicks: Array.from({ length: 12 }, (_, i) => [i % 6 === 0 ? 2 : i % 3 === 0 ? 1 : 0, i * .3]) };
const held = n => ({ notes: beats(n), clicks: Array.from({ length: Math.ceil(n) }, (_, i) => [i ? 1 : 2, i * .6]) });

/* id, picture, name, what else it is called, short meaning for the quiz, the explanation, sound. ear: can be picked out by listening */
const S = (id, art, name, also, q, say, play, ear) => ({ id, art, name, also, q, say, play, ear });
const TOPICS = [
{ id: 's:length', title: 'How long notes last', say: 'The shape of a note tells you how long to hold it. Count steady beats out loud: one, two, three, four.', signs: [
  S('w', () => onStave(w => nt(w / 2, 34, 'w')), 'Semibreve', 'ronde, whole note', 'Hold for 4 beats', 'Hollow, with no stem. The longest one you will see much of.', held(4)),
  S('h', () => onStave(w => nt(w / 2, 32, 'h')), 'Minim', 'blanche, half note', 'Hold for 2 beats', 'Hollow, with a stem. Half as long as a semibreve.', held(2)),
  S('q', () => onStave(w => nt(w / 2, 32, 'q')), 'Crotchet', 'noire, quarter note', 'Hold for 1 beat', 'Filled in, with a stem. Usually this is the beat you tap your foot to.', held(1)),
  S('e', () => onStave(w => nt(w / 2, 32, 'e')), 'Quaver', 'croche, eighth note', 'Half a beat', 'Filled in, with one tail. Two of them fit in a beat.', { notes: [[67, 0, .28, .6], [67, .6, .28, .6]], clicks: [[2, 0], [1, .6]] }),
  S('ee', () => onStave(w => pair(w / 2 - 20, w / 2 + 20, 32, 32)), 'Two quavers joined', 'deux croches', 'Two notes sharing 1 beat', 'When quavers sit together, a beam joins them instead of tails. Count one and, two and.', { notes: run([67, 67, 67, 67], .3), clicks: [[2, 0], [1, .6]] }),
  S('s', () => onStave(w => nt(w / 2, 32, 's')), 'Semiquaver', 'double croche, sixteenth note', 'A quarter of a beat', 'Two tails, or two beams when they are joined. Four of them fit in a beat.', { notes: run(Array(8).fill(67), .15), clicks: [[2, 0], [1, .6]] }),
  S('dot', () => onStave(w => nt(w / 2, 32, 'h', { dot: true })), 'Dotted minim', 'blanche pointée, dotted half note', 'Hold for 3 beats', 'A dot after a note adds half as much again. A minim is 2 beats, so with a dot it is 2 and 1, which makes 3. It works on any note.', held(3)),
  S('tie', () => onStave(w => nt(38, 32, 'h') + nt(w - 38, 32, 'q') + SP.curve(45, w - 45, SP.y(32, ST) + 9, 11)), 'Tie', 'liaison de prolongation', 'Join two of the same note into one', 'A curve between two notes on the same line or space. Play once and hold for both. Here that is 2 and 1, so 3 beats.', held(3)),
  S('tri', () => onStave(w => { const e = 26; return [w / 2 - 30, w / 2, w / 2 + 30].map(x => nt(x, 32, 'e', { noFlag: true, up: true, end: e })).join('') + beam(w / 2 - 23, w / 2 + 38, e) + SP.text(w / 2 + 7, 20, '3', 'class="wd" text-anchor="middle" font-size="17"'); }), 'Triplet', 'triolet', 'Three notes in the time of two', 'A little 3 over the group. Fit all three evenly into one beat. Say tri-po-let.', { notes: run([67, 67, 67, 67, 67, 67], .2), clicks: [[2, 0], [1, .6]] }),
] },
{ id: 's:rests', title: 'Rests, when you don\'t play', say: 'Silence is part of the music. Every note has a rest that lasts just as long.', signs: [
  S('r4', () => rest('r4'), 'Semibreve rest', 'pause, whole rest', 'Quiet for 4 beats, or a whole bar', 'A block hanging under a line. It also means a whole bar of silence, whatever the time signature.', { clicks: [[2, 0], [1, .6], [1, 1.2], [1, 1.8]], notes: [[67, 2.4, .5, .6]] }),
  S('r2', () => rest('r2'), 'Minim rest', 'demi-pause, half rest', 'Quiet for 2 beats', 'A block sitting on top of a line, like a hat. Hat sits, hole hangs.', { clicks: [[2, 0], [1, .6]], notes: [[67, 1.2, .5, .6]] }),
  S('r1', () => rest('r1'), 'Crotchet rest', 'soupir, quarter rest', 'Quiet for 1 beat', 'The squiggle. Lift your hand and breathe for one beat.', { clicks: [[2, 0], [1, .6], [1, 1.2], [1, 1.8]], notes: [[67, 0, .5, .6], [67, 1.2, .5, .6]] }),
  S('r8', () => rest('r8'), 'Quaver rest', 'demi-soupir, eighth rest', 'Quiet for half a beat', 'One little flag, the same as a quaver has one tail.', { clicks: [[2, 0], [1, .6]], notes: [[67, .3, .28, .6], [67, .9, .28, .6]] }),
  S('r16', () => rest('r16'), 'Semiquaver rest', 'quart de soupir, sixteenth rest', 'Quiet for a quarter of a beat', 'Two flags, the same as a semiquaver has two tails.', { clicks: [[2, 0], [1, .6]], notes: [[67, .15, .13, .6], [67, .3, .13, .6], [67, .45, .13, .6], [67, .75, .13, .6], [67, .9, .13, .6], [67, 1.05, .13, .6]] }),
] },
{ id: 's:stave', title: 'The stave, clefs and bars', say: 'The map everything else sits on.', signs: [
  S('stave', () => onStave(() => ''), 'Stave', 'portée, staff', 'The five lines notes sit on', 'Five lines and four spaces. Higher on the page sounds higher.', { notes: run([64, 65, 67, 69, 71, 72, 74, 76, 77], .22) }),
  S('treble', () => onStave(w => SP.mid('gclef', w / 2, ST + 30)), 'Treble clef', 'clé de sol, G clef', 'Higher notes, mostly the right hand', 'Its curl wraps around the G line, second from the bottom.', { notes: [[67, 0, 1.2, .6]] }),
  S('bass', () => onStave(w => SP.mid('fclef', w / 2, ST + 10)), 'Bass clef', 'clé de fa, F clef', 'Lower notes, mostly the left hand', 'Its two dots sit either side of the F line, second from the top.', { notes: [[53, 0, 1.2, .6]] }),
  S('bar', () => onStave(w => nt(35, 32, 'h') + SP.bar(w / 2, ST) + nt(w - 35, 33, 'h')), 'Bar line', 'barre de mesure', 'Splits the music into bars', 'Each bar holds the same number of beats. The first beat of a bar feels a bit stronger.', count(4)),
  S('end', () => onStave(w => SP.bar(w - 12, ST) + SP.bar(w - 5.500, ST, 5) + nt(w / 2, 32, 'h')), 'Final bar line', 'double barre finale', 'The end of the piece', 'One thin line and one thick one. You made it.', { notes: [[60, 0, 1.4, .6], [64, 0, 1.4, .6], [67, 0, 1.4, .6]] }),
  S('ledger', () => onStave(w => nt(w / 2, 28, 'q', { up: true }) + `<path class="bl" d="M${w / 2 - 17} ${SP.y(28, ST)}h34"/>`), 'Ledger line', 'ligne supplémentaire', 'A little extra line for notes off the stave', 'For notes too high or too low to fit. This one is middle C.', { notes: [[60, 0, 1.2, .6]] }),
  S('t44', () => timeSig(4, 4), 'Four four time', '4/4, quatre temps', '4 beats in every bar', 'The top number is how many beats in a bar. The bottom number is what sort of beat, and 4 means crotchets. Most songs are in this.', count(4)),
  S('t34', () => timeSig(3, 4), 'Three four time', '3/4, trois temps', '3 beats in every bar', 'Waltz time. ONE two three, ONE two three.', count(3)),
  S('t68', () => timeSig(6, 8), 'Six eight time', '6/8, deux temps ternaires', '6 quavers in every bar', 'An 8 at the bottom means quavers. Feel two big beats with three quavers in each, like a lullaby rocking.', six),
] },
{ id: 's:sharps', title: 'Sharps, flats and keys', say: 'Signs that move a note up or down by one key.', signs: [
  S('sharp', () => onStave(w => nt(w / 2 + 8, 31, 'q', { acc: 1 })), 'Sharp', 'dièse', 'Up one key, to the right', 'Play the very next key to the right, black or white. It lasts until the end of the bar.', { notes: [[65, 0, .6, .55], [66, .7, 1, .55]] }),
  S('flat', () => onStave(w => nt(w / 2 + 8, 34, 'q', { acc: -1 })), 'Flat', 'bémol', 'Down one key, to the left', 'Play the very next key to the left. It lasts until the end of the bar.', { notes: [[71, 0, .6, .55], [70, .7, 1, .55]] }),
  S('nat', () => onStave(w => nt(w / 2 + 8, 31, 'q', { acc: 2 })), 'Natural', 'bécarre', 'Cancels a sharp or a flat', 'Go back to the plain white key.', { notes: [[66, 0, .6, .55], [65, .7, 1, .55]] }),
  S('key', () => onStave(w => SP.g('gclef', 14, ST + 30) + SP.g('sharp', 58, ST) + SP.g('sharp', 68, ST + 15)), 'Key signature', 'armure', 'Sharps or flats for the whole line', 'Sharps or flats right after the clef count for every one of those notes, all the way along. These two mean every F and every C is sharp.', { notes: run([62, 64, 66, 67, 69, 71, 73, 74], .28) }),
] },
{ id: 's:loud', title: 'Loud and soft', say: 'The letters under the notes come from Italian. p is for piano, which means soft. f is for forte, which means loud. m is for mezzo, which means medium. Musicians call all this dynamics, or les nuances in French.', signs: [
  S('pp', () => dyn('pp'), 'Pianissimo', 'pp', 'Very soft', 'Two ps, so softer than soft. Barely press, as if someone is asleep next door.', { notes: loud(.07) }, true),
  S('p', () => dyn('p'), 'Piano', 'p', 'Soft', 'Gentle and light, but clear.', { notes: loud(.16) }),
  S('mp', () => dyn('mp'), 'Mezzo piano', 'mp', 'Medium soft', 'A touch quieter than normal talking.', { notes: loud(.3) }),
  S('mf', () => dyn('mf'), 'Mezzo forte', 'mf', 'Medium loud', 'Normal playing. If nothing is marked, play about here.', { notes: loud(.48) }),
  S('f', () => dyn('f'), 'Forte', 'f', 'Loud', 'Strong and full. Use the weight of your arm, don\'t bang.', { notes: loud(.75) }),
  S('ff', () => dyn('ff'), 'Fortissimo', 'ff', 'Very loud', 'Two fs, so louder than loud.', { notes: loud(1) }, true),
  S('cresc', () => hair(true), 'Crescendo', 'cresc.', 'Get louder bit by bit', 'It opens out, so the sound opens out too.', { notes: run([...five, 69, 71, 72], .32, null, t => .07 + .93 * t * t) }, true),
  S('dim', () => hair(false), 'Diminuendo', 'dim. or decrescendo', 'Get softer bit by bit', 'It closes up, so the sound fades down.', { notes: run([72, 71, 69, 67, 65, 64, 62, 60], .32, null, t => .07 + .93 * (1 - t) ** 2) }, true),
] },
{ id: 's:tempo', title: 'Tempo, how fast to go', say: 'Tempo is the speed of the beat. It is written above the first line, often in Italian. The number is beats a minute, the same as on the metronome. The numbers here are a guide, people don\'t all agree on them.', signs: [
  S('mm', () => sigArt(w => SP.note({ x: 52, dia: 32, top: 38, kind: 'q', up: true }) + SP.text(74, 76, '= 100', 'class="wd" font-size="27"')), 'Metronome mark', 'indication métronomique', 'Exactly how many beats a minute', 'This one says 100 crotchets, or noires, every minute. Set the metronome to 100 to hear it.', { clicks: Array.from({ length: 6 }, (_, i) => [1, i * .6]) }),
  S('largo', () => word('Largo', 'about 50'), 'Largo', 'large, très lent', 'Very slow and broad', 'Loads of time. Let every note ring.', { notes: speed(50) }, true),
  S('adagio', () => word('Adagio', 'about 70'), 'Adagio', 'lent, à l\'aise', 'Slow and easy', 'Slow and calm, but it keeps moving.', { notes: speed(70) }),
  S('andante', () => word('Andante', 'about 90'), 'Andante', 'allant', 'Walking pace', 'A steady stroll down the road.', { notes: speed(90) }),
  S('moderato', () => word('Moderato', 'about 110'), 'Moderato', 'modéré', 'Medium speed', 'Not slow, not fast.', { notes: speed(112) }),
  S('allegro', () => word('Allegro', 'about 140'), 'Allegro', 'vif, joyeux', 'Fast and cheerful', 'Quick and bright.', { notes: speed(140) }),
  S('presto', () => word('Presto', 'about 180'), 'Presto', 'très rapide', 'Very fast', 'As quick as you can go and still be tidy.', { notes: speed(200) }, true),
  S('rit', () => word('rit.', 'ritardando'), 'Ritardando', 'en ralentissant', 'Slow down bit by bit', 'You hear it at the end of nearly every song.', { notes: slide(t => .26 + .6 * t * t) }, true),
  S('accel', () => word('accel.', 'accelerando'), 'Accelerando', 'en accélérant', 'Speed up bit by bit', 'Like a train getting going. In the Hall of the Mountain King does this.', { notes: slide(t => .62 - .46 * t) }, true),
  S('atempo', () => word('a tempo'), 'A tempo', 'au mouvement', 'Go back to the normal speed', 'You see it after a rit. or an accel.', { notes: [...slide(t => .3 + .4 * t), ...run(TUNE, .3).map(n => [n[0], n[1] + 4.1, n[2], n[3]])] }),
  S('ferm', () => onStave(w => nt(w / 2, 34, 'h', { up: false }) + SP.mid('fermata', w / 2, 27)), 'Pause', 'point d\'orgue, fermata', 'Hold longer than written', 'The beat stops and waits for you. Hold it as long as feels right.', { notes: [[60, 0, .4, .55], [64, .45, .4, .55], [67, .9, 2.4, .55]] }),
] },
{ id: 's:touch', title: 'How to play each note', say: 'Little marks that change the touch, not the note.', signs: [
  S('stac', () => onStave(w => [35, w / 2, w - 35].map((x, i) => nt(x, 31 + i, 'q') + `<circle cx="${x}" cy="${SP.y(31 + i, ST) + 12}" r="2.300"/>`).join('')), 'Staccato', 'piqué, détaché', 'Short and bouncy', 'A dot above or below the note. Flick off the key as if it was hot. Don\'t mix it up with a dot beside a note, which makes it longer.', { notes: run(five, .34, .07, .6) }, true),
  S('leg', () => onStave(w => [30, 60, 90, 120].map((x, i) => nt(x, 31 + i, 'q', { up: true })).join('') + SP.curve(28, 122, 87, 13)), 'Slur, legato', 'liaison d\'expression, lié', 'Smooth, no gaps', 'A curve over different notes. Let one key come up just as the next goes down.', { notes: run(five, .34, .42, .5) }, true),
  S('acc', () => onStave(w => nt(w / 2, 32, 'q') + SP.mid('accent', w / 2, 96)), 'Accent', 'accent', 'Play this note stronger', 'Give this one a push, then go back to normal.', { notes: [60, 60, 60, 60, 60, 60].map((m, i) => [m, i * .36, .32, i % 3 ? .22 : .95]) }),
  S('ten', () => onStave(w => nt(w / 2, 32, 'q') + `<path d="M${w / 2 - 8} 79h16v3h-16z"/>`), 'Tenuto', 'tenu', 'Hold for its full length', 'Lean on it a little and hold it right to the end.', { notes: run(five, .45, .45, .55) }),
  S('trill', () => onStave(w => nt(w / 2, 34, 'h', { up: false }) + SP.mid('trill', w / 2, 27)), 'Trill', 'trille', 'Wobble quickly with the note above', 'Swap fast between this note and the next one up.', { notes: [...run(Array.from({ length: 14 }, (_, i) => i % 2 ? 74 : 72), .085, .08, .5), [72, 1.2, .8, .5]] }, true),
  S('chord', () => onStave(w => nt(w / 2, 30, 'q', { noStem: true }) + nt(w / 2, 32, 'q', { noStem: true }) + nt(w / 2, 34, 'q', { up: true, end: ST - 20 }) + `<path class="stem" d="M${w / 2 + 7.500} ${SP.y(34, ST)}V${SP.y(30, ST)}"/>`), 'Chord', 'accord', 'Notes played at the same time', 'Notes stacked on one stem. Press them all together.', { notes: [64, 67, 71].map(m => [m, 0, 1.4, .5]) }, true),
  S('grace', () => onStave(w => { const p = pen(6.500), y = SP.y(33, ST); return p.note({ x: w / 2 - 20, dia: 38, top: y, kind: 'e', up: true }) + `<path class="stem" d="M${w / 2 - 22} ${y - 8}l14 -9"/>` + nt(w / 2 + 6, 34, 'q'); }), 'Grace note', 'appoggiature brève, acciaccatura', 'A quick note squeezed in just before', 'The tiny crossed out one. Flick it in just ahead of the big note.', { notes: [[69, 0, .07, .45], [71, .08, .8, .6], [69, 1, .07, .45], [71, 1.08, .8, .6]] }),
  S('ped', () => onStave(w => nt(35, 32, 'q') + nt(75, 34, 'q', { up: true }) + SP.g('ped', 14, 104) + SP.g('pedup', w - 32, 104)), 'Pedal', 'pédale', 'Press the right pedal, lift at the star', 'The right pedal lets the notes ring on after your fingers leave.', { notes: [[60, 0, 2.6, .5], [64, .35, 2.25, .5], [67, .7, 1.9, .5], [72, 1.05, 1.55, .5]] }),
  S('va', () => onStave(w => nt(45, 34, 'q', { up: false }) + nt(90, 35, 'q', { up: false }) + SP.g('ottava', 24, 24) + `<path class="hp" stroke-dasharray="6 5" d="M64 15H${w - 14}v9"/>`), '8va, ottava', 'à l\'octave', 'Play eight notes higher', 'Same notes, moved up to the next C, D, E and so on. It saves a pile of ledger lines.', { notes: [[71, 0, .5, .5], [72, .5, .5, .5], [83, 1.3, .5, .5], [84, 1.8, .8, .5]] }),
] },
{ id: 's:road', title: 'Finding your way round the page', say: 'Road signs. They save writing the same music twice.', signs: [
  S('rep', () => onStave(w => { const d = x => `<circle cx="${x}" cy="${ST + 15}" r="2.600"/><circle cx="${x}" cy="${ST + 25}" r="2.600"/>`; return SP.bar(8, ST, 5) + SP.bar(14, ST) + d(20) + nt(50, 32, 'q') + nt(90, 33, 'q') + d(w - 20) + SP.bar(w - 14, ST) + SP.bar(w - 8, ST, 5); }), 'Repeat', 'barres de reprise', 'Play this part again', 'Go back to the dots that face the other way, or to the start if there are none.', { notes: [...run([64, 65, 67], .35), ...run([64, 65, 67], .35).map(n => [n[0], n[1] + 1.3, n[2], n[3]])] }),
  S('ends', () => onStave(w => `<path class="hp" d="M10 30V16H70V30M80 30V16H${w - 8}"/>` + SP.text(15, 29, '1.', 'class="ws" font-size="13"') + SP.text(85, 29, '2.', 'class="ws" font-size="13"') + nt(38, 32, 'h', { end: 44 }) + `<circle cx="65" cy="${ST + 15}" r="2.300"/><circle cx="65" cy="${ST + 25}" r="2.300"/>` + SP.bar(71, ST) + SP.bar(76, ST, 4) + nt(112, 30, 'h', { end: 48 })), 'First and second endings', 'première et deuxième fois', 'A different ending the second time', 'First time through, play under 1 and go back. Next time, skip 1 and play under 2.'),
  S('dc', () => word('D.C.', 'da capo'), 'Da capo', 'depuis le début', 'Go back to the very start', 'Capo means head. D.C. al Fine means go to the top, then play until you see Fine.'),
  S('ds', () => word('D.S.', 'dal segno'), 'Dal segno', 'depuis le signe', 'Go back to the sign', 'Go back to the fancy S sign and carry on from there.'),
  S('segno', () => sigArt(w => SP.mid('segno', w / 2, 80, 1.5)), 'Segno', 'signe de renvoi', 'The spot D.S. sends you back to', 'Segno is Italian for sign.'),
  S('coda', () => sigArt(w => SP.mid('coda', w / 2, 71, 1.35)), 'Coda', 'coda', 'Jump to the special ending', 'When you are told to, jump from one of these to the other. Coda means tail.'),
  S('fine', () => word('Fine'), 'Fine', 'fin', 'Stop here, after going back', 'Say fee-nay. It is Italian for the end. Only stop here once you have been sent back.'),
] },
];
TOPICS.forEach(t => { t.lesson = true; t.topic = true; t.by = 'The signs'; });
const WORDY = new Set(['largo', 'adagio', 'andante', 'moderato', 'allegro', 'presto', 'rit', 'accel', 'atempo', 'dc', 'ds', 'fine']);
const topicOf = id => TOPICS.find(t => t.id === id);

/* ---------- the screen ---------- */
const Sg = { on: false, t: null, q: null };
const sKnown = s => (DB.signs[s.id] || 0) >= 2;
function playSign(p) {
  Sound.start(); Sound.hush(); (Sg.later || []).forEach(clearTimeout); if (!p) return 0;
  if (Sg.out) Sg.out.disconnect(); if (Sound.ctx) { Sg.out = Sound.ctx.createGain(); Sg.out.connect(Sound.out); }
  (p.notes || []).forEach(n => Sound.note(n[0], n[1] + .06, n[2], n[3])); (p.clicks || []).forEach(c => Sound.click(c[0], c[1] + .06, Sg.out)); return 1;
}
function stopSign() { Sg.q = null; clearTimeout(Sg.wait); if (Sg.out) { Sg.out.disconnect(); Sg.out = null; } Sound.hush(); }
function signs(id) {
  stopPlay(); stopSign(); show('signs'); const t = Sg.t = topicOf(id) || TOPICS[0]; $('#sgTitle').textContent = t.title;
  $('#sgQuiz').hidden = false; $('#sgQuiz').textContent = 'Quiz me'; $('#sgQuiz').onclick = () => quiz(t.signs, t);
  const nx = TOPICS[TOPICS.indexOf(t) + 1];
  $('#sgBody').innerHTML = `<p class="lead">${esc(t.say)}</p><ul class="cards">${t.signs.map((s, i) => `<li>${s.art()}<div><h3>${esc(s.name)}</h3><p class="also">${esc(s.also)}</p><p><b>${esc(s.q)}.</b> ${esc(s.say)}</p>${s.play ? `<button class="ghost" data-play="${i}">Hear it</button>` : ''}</div></li>`).join('')}</ul><div class="acts"><button class="big" data-quiz>Quiz me on these</button>${nx ? `<button class="ghost" data-topic="${nx.id}">Next: ${esc(nx.title)}</button>` : ''}<button class="ghost" data-all>Quiz on all the signs</button></div>`;
  $('#sgBody').scrollTop = 0;
}
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
function quiz(pool, topic) {
  stopSign(); const list = shuffle(pool).sort((a, b) => (DB.signs[a.id] || 0) - (DB.signs[b.id] || 0)).slice(0, Math.max(8, topic ? pool.length : 12)); Sg.q = { list: shuffle(list), i: 0, right: 0, topic, first: list.length }; $('#sgQuiz').hidden = true; $('#sgTitle').textContent = topic ? topic.title : 'All the signs'; ask2();
}
function ask2() {
  const z = Sg.q, s = z.list[z.i], home = TOPICS.find(t => t.signs.includes(s)), mates = home.signs.filter(x => x !== s), wordy = WORDY.has(s.id), bare = home.id === 's:loud' || /^\d/.test(s.also);
  /* a sign that is just a word can't be asked by name, the picture would give it away */
  const kinds = wordy ? ['mean', 'what'] : ['name', 'pic', 'mean', 'what']; if (s.ear && home.signs.filter(x => x.ear).length > 2) kinds.push('ear', 'ear');
  z.kind = kinds[Math.floor(Math.random() * kinds.length)]; z.s = s; z.done = false;
  const opts = z.opts = shuffle([s, ...shuffle(z.kind === 'ear' ? mates.filter(x => x.ear) : mates).slice(0, 3)]), pics = z.kind === 'pic' || z.kind === 'mean', also = o => bare ? '' : `<small>${esc(o.also)}</small>`;
  const ask = { name: 'What is this called?', pic: `Find this one: ${s.name}`, mean: `Which one means: ${s.q}?`, ear: 'Listen. Which one is it?', what: 'What does this mean?' }[z.kind];
  const label = o => z.kind === 'what' ? `<b>${esc(o.q)}</b>` : `<b>${esc(o.name)}</b>` + (z.kind === 'ear' ? `<small>${esc(o.q)}</small>` : also(o));
  $('#sgBody').innerHTML = `<p class="qn">${z.i + 1} of ${z.list.length}</p><h2 class="qa" id="qAsk">${esc(ask)}</h2>${z.kind === 'pic' && !bare ? `<p class="also">${esc(s.also)}</p>` : ''}${z.kind === 'name' || z.kind === 'what' ? `<div class="bigSign">${s.art()}</div>` : ''}${z.kind === 'ear' ? '<div class="acts mid"><button class="big" data-again>Hear it again</button></div>' : ''}
    <div class="opts ${pics ? 'pics' : ''}">${opts.map((o, i) => `<button data-o="${i}" ${pics ? `aria-label="Picture ${i + 1}"` : ''}>${pics ? o.art() : label(o)}</button>`).join('')}</div><div id="qSay" role="status" aria-live="polite"></div>`;
  $('#sgBody').scrollTop = 0; if (z.kind === 'ear') playSign(s.play);
}
function pickSign(i) {
  const z = Sg.q; if (!z || z.done) return; z.done = true; touchTime(); const o = z.opts[i], ok = o === z.s, bs = [...$('#sgBody').querySelectorAll('[data-o]')]; DB.signs[z.s.id] = clamp((DB.signs[z.s.id] || 0) + (ok ? 1 : -1), 0, 4); if (ok) z.right++; else z.list.length < z.first + 4 && z.list.push(z.s); save();
  bs[z.opts.indexOf(z.s)].classList.add('yes'); if (!ok) bs[i].classList.add('no'); if (ok && z.kind !== 'ear') playSign(z.s.play);
  $('#qSay').className = ok ? 'ok' : 'bad'; $('#qSay').innerHTML = `<p><b>${ok ? 'Yes.' : `Not that one, that was: ${esc(o.name)}. The answer is: ${esc(z.s.name)}.`}</b> ${esc(z.s.q)}. ${esc(z.s.say)}</p><button class="big" data-next>${z.i + 1 < z.list.length ? 'Next' : 'See how I went'}</button>`; $('#qSay button').focus({ preventScroll: true }); $('#qSay').scrollIntoView({ block: 'nearest' });
}
function nextSign() {
  const z = Sg.q; z.i++; if (z.i < z.list.length) { ask2(); return; } const pct = z.right / z.list.length, st = pct >= .95 ? 3 : pct >= .8 ? 2 : pct >= .5 ? 1 : 0; stopSign();
  if (z.topic) { DB.songs[z.topic.id] = { stars: Math.max(starsOf(z.topic.id), st) }; } DB.days[dayKey()] = DB.days[dayKey()] || 1; save(); const nx = z.topic && TOPICS[TOPICS.indexOf(z.topic) + 1];
  $('#sgBody').innerHTML = `<h2 class="qa">${pct >= .95 ? 'Ka pai, you know these' : pct >= .8 ? 'Nice one' : pct >= .5 ? 'Getting there' : 'Good start, have another look'}</h2>${stars(st)}<p class="qn">${z.right} of ${z.list.length} right.</p><div class="acts mid"><button class="big" data-redo>Go again</button>${z.topic ? `<button class="ghost" data-topic="${z.topic.id}">Look at them again</button>` : ''}${nx ? `<button class="ghost" data-topic="${nx.id}">Next: ${esc(nx.title)}</button>` : ''}<button class="ghost" data-home>Back to songs</button></div>`; Sg.redo = () => z.topic ? quiz(z.topic.signs, z.topic) : quiz(TOPICS.flatMap(t => t.signs));
}
function wireSigns() {
  $('#sgBody').onclick = e => { const b = e.target.closest('button'); if (!b) return; const d = b.dataset; if (d.play != null) playSign(Sg.t.signs[+d.play].play); else if ('quiz' in d) quiz(Sg.t.signs, Sg.t); else if ('all' in d) quiz(TOPICS.flatMap(t => t.signs)); else if (d.topic) signs(d.topic); else if (d.o != null) pickSign(+d.o); else if ('next' in d) nextSign(); else if ('again' in d) playSign(Sg.q.s.play); else if ('redo' in d) Sg.redo(); else if ('home' in d) home(); };
  $('#sgBack').onclick = () => { if (Sg.q && Sg.t && Sg.q.topic) signs(Sg.t.id); else home(); };
}
if (typeof module !== 'undefined') module.exports = { TOPICS };
