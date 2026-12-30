/* Music basics: turning written songs into a score, working out fingering, importing MIDI. */
const LETTERS = 'CDEFGAB', SEMI = [0, 2, 4, 5, 7, 9, 11];
const DUR = { w: 4, h: 2, q: 1, e: 0.5, s: 0.25 };
const SHARP_ORDER = 'FCGDAEB', FLAT_ORDER = 'BEADGCF';
const EPS = 1e-6;

const isBlack = m => [1, 3, 6, 8, 10].includes(((m % 12) + 12) % 12);
/* Position counted in white keys, black keys sit half way. */
const keyPos = m => { const o = Math.floor(m / 12), p = m % 12; return o * 7 + [0, .5, 1, 1.5, 2, 3, 3.5, 4, 4.5, 5, 5.5, 6][p]; };
const whiteMidi = i => Math.floor(i / 7) * 12 + SEMI[((i % 7) + 7) % 7];
const midiHz = m => 440 * Math.pow(2, (m - 69) / 12);

function parsePitch(s) {
  const r = /^([A-G])(##|#|bb|b)?(-?\d)$/.exec(s);
  if (!r) throw new Error('Bad pitch ' + s);
  const L = LETTERS.indexOf(r[1]), alter = !r[2] ? 0 : (r[2][0] === '#' ? 1 : -1) * r[2].length, oct = +r[3];
  return { midi: 12 * (oct + 1) + SEMI[L] + alter, letter: L, alter, oct, dia: oct * 7 + L };
}
/* Spell a MIDI number for a key. fifths > 0 means sharps, < 0 means flats. */
function spell(midi, fifths = 0) {
  const pc = midi % 12, names = fifths < 0
    ? [[0, 0], [1, -1], [1, 0], [2, -1], [2, 0], [3, 0], [4, -1], [4, 0], [5, -1], [5, 0], [6, -1], [6, 0]]
    : [[0, 0], [0, 1], [1, 0], [1, 1], [2, 0], [3, 0], [3, 1], [4, 0], [4, 1], [5, 0], [5, 1], [6, 0]];
  const [L, alter] = names[pc], oct = Math.floor(midi / 12) - 1;
  return { midi, letter: L, alter, oct, dia: oct * 7 + L };
}
const SOLFEGE = ['Do', 'Ré', 'Mi', 'Fa', 'Sol', 'La', 'Si'];
const accText = a => a === 1 ? '\u266f' : a === -1 ? '\u266d' : a === 2 ? '\u266f\u266f' : a === -2 ? '\u266d\u266d' : '';
function noteName(n, style = 'abc', oct = false) {
  return (style === 'doremi' ? SOLFEGE[n.letter] : LETTERS[n.letter]) + accText(n.alter) + (oct ? n.oct : '');
}
function keyAlter(letter, fifths) {
  const L = LETTERS[letter];
  if (fifths > 0 && SHARP_ORDER.indexOf(L) < fifths) return 1;
  if (fifths < 0 && FLAT_ORDER.indexOf(L) < -fifths) return -1;
  return 0;
}

/* One hand: bars split by |, notes like E4q, chords C3+E3+G3h, rests rq, dots q., ties ~, fingers :135 */
function parseHand(text, hand, barLens, out) {
  const bars = text.trim().split('|').map(b => b.trim()).filter(Boolean);
  let t = 0; const evs = [];
  bars.forEach((b, bi) => {
    const t0 = t;
    for (const tok of b.split(/\s+/)) {
      const r = /^(r|[A-G][^whqes]*?)([whqes])(\.?)(~?)(?::(\d+))?$/.exec(tok);
      if (!r) throw new Error(`Bad note "${tok}" in bar ${bi + 1}`);
      const d = DUR[r[2]] * (r[3] ? 1.5 : 1);
      const ev = { t, d, bar: bi, hand, rest: r[1] === 'r', notes: [], tieOut: !!r[4], tieIn: false };
      if (!ev.rest) {
        ev.notes = r[1].split('+').map(parsePitch).sort((a, b) => a.midi - b.midi);
        if (r[5]) ev.setFingers = [...r[5]].map(Number);
        const p = evs[evs.length - 1];
        if (p && p.tieOut) ev.tieIn = true;
      }
      evs.push(ev); t += d;
    }
    const len = t - t0;
    if (barLens[bi] == null) barLens[bi] = len;
    else if (Math.abs(barLens[bi] - len) > EPS) throw new Error(`${out.id}: bar ${bi + 1} ${hand} is ${len} beats, expected ${barLens[bi]}`);
  });
  return evs;
}

function buildScore(song) {
  const barLens = [];
  const R = song.evR || parseHand(song.rh || '', 'R', barLens, song);
  const L = song.evL || (song.lh ? parseHand(song.lh, 'L', barLens, song) : []);
  const lens = song.barLens || barLens;
  let t = 0; const bars = lens.map((len, i) => { const b = { i, t, len }; t += len; return b; });
  const full = song.meter[0] * 4 / song.meter[1];
  const pickup = bars.length && bars[0].len < full - EPS;
  bars.forEach((b, i) => { b.num = pickup ? i : i + 1; });
  const score = { song, bars, R, L, len: t, full, pickup, fifths: song.key || 0, meter: song.meter };
  let id = 0;
  for (const ev of [...R, ...L]) { ev.id = id++; ev.notes.forEach(n => { n.ev = ev; n.hand = ev.hand; }); }
  for (const H of [R, L]) fingerHand(H.filter(e => !e.rest), H === R ? 1 : -1);
  score.steps = buildSteps(score);
  return score;
}

/* Everything that must be struck, grouped by the moment it is struck. */
function buildSteps(score) {
  const m = new Map();
  for (const ev of [...score.R, ...score.L]) {
    if (ev.rest || ev.tieIn) continue;
    const k = Math.round(ev.t * 1000);
    if (!m.has(k)) m.set(k, { t: ev.t, bar: ev.bar, notes: [] });
    for (const n of ev.notes) {
      let d = ev.d, e = ev; const H = ev.hand === 'R' ? score.R : score.L;
      while (e && e.tieOut) { e = H[H.indexOf(e) + 1]; if (e) d += e.d; }
      n.sound = d;
      m.get(k).notes.push(n);
    }
  }
  const steps = [...m.values()].sort((a, b) => a.t - b.t);
  steps.forEach((s, i) => { s.i = i; s.notes.forEach(n => { n.step = i; }); });
  return steps;
}

/* Suggested fingering. Shortest path over finger choices: keep the hand still, keep the thumb off
   black keys, keep chords inside a comfortable stretch. dir is 1 for right hand, -1 for left. */
function fingerHand(evs, dir) {
  const combos = k => { const r = []; const go = (s, a) => { if (a.length === k) { r.push(a); return; } for (let f = s; f <= 5; f++) go(f + 1, [...a, f]); }; go(1, []); return r; };
  const C = [null, combos(1), combos(2), combos(3), combos(4), combos(5)];
  const x = n => dir * keyPos(n.midi);
  let prev = null; const back = [];
  evs.forEach((ev, i) => {
    const ns = dir > 0 ? ev.notes : [...ev.notes].reverse();
    let opts;
    if (ns.length > 5) opts = [[1, 2, 3, 4, 5]];
    else opts = C[ns.length];
    if (ev.setFingers) opts = [dir > 0 ? ev.setFingers : [...ev.setFingers].reverse()];
    const pe = evs[i - 1], gap = pe ? ev.t - (pe.t + pe.d) : 9;
    const cur = opts.map(o => {
      let c = 0, base = 0;
      o.forEach((f, j) => {
        if (!ns[j]) return;
        base += x(ns[j]) - (f - 1);
        if (f === 1 && isBlack(ns[j].midi)) c += 1.2;
        if (f === 5 && isBlack(ns[j].midi)) c += 0.4;
        c += [0, 0, 0, 0, 0.25, 0.15][f];
        if (j) {
          const span = x(ns[j]) - x(ns[j - 1]), df = f - o[j - 1], th = o[j - 1] === 1;
          c += Math.max(0, span - df - (th ? 3 : 0.6)) * 2 + Math.max(0, df - span - 0.5) * 1.5 + Math.abs(span - df) * 0.25;
        }
      });
      base /= ns.length;
      let best = { c: c, from: -1 };
      if (prev) {
        best = { c: Infinity, from: -1 };
        prev.forEach((p, pi) => {
          let k = p.c + c; const shift = base - p.base;
          k += Math.min(Math.abs(shift), 4) * (gap > 0.4 ? 0.5 : 1) + (Math.abs(shift) > 0.6 ? 0.5 : 0);
          if (ns.length === 1 && p.ns.length === 1) {
            const dx = x(ns[0]) - x(p.ns[0]), df = o[0] - p.o[0];
            if (dx === 0 && df !== 0) k += 1.5;
            if (dx !== 0 && df === 0) k += 2.5;
            if (dx * df < 0) {               /* crossing: fine only thumb under or over the thumb */
              const under = dx > 0 && o[0] === 1 && p.o[0] >= 2 && p.o[0] <= 4 && dx <= 2;
              const over = dx < 0 && p.o[0] === 1 && o[0] >= 2 && o[0] <= 4 && dx >= -2;
              k += under || over ? (Math.max(p.o[0], o[0]) === 3 ? -0.8 : -0.3) : 4;
            } else if (df !== 0) {
              const stretch = Math.abs(dx) - Math.abs(df), th = o[0] === 1 || p.o[0] === 1;
              k += Math.max(0, stretch - (th ? 2.5 : 0.6)) * 1.2;
            }
          }
          if (k < best.c) best = { c: k, from: pi };
        });
      }
      return { c: best.c, from: best.from, base, o, ns };
    });
    back.push(cur); prev = cur;
  });
  if (!prev) return;
  let j = prev.reduce((b, p, i) => p.c < prev[b].c ? i : b, 0);
  for (let i = back.length - 1; i >= 0; i--) {
    const s = back[i][j]; s.ns.forEach((n, k) => { n.finger = s.o[k] || 5; }); j = s.from;
  }
}

/* ---------- MIDI file import ---------- */
function readMidi(buf) {
  const d = new DataView(buf), u8 = new Uint8Array(buf); let p = 0;
  const tag = () => { const s = String.fromCharCode(...u8.slice(p, p + 4)); p += 4; return s; };
  if (u8.length < 14 || tag() !== 'MThd') throw new Error('That does not look like a MIDI file.');
  const hl = d.getUint32(p); p += 4; const nt = d.getUint16(p + 2), div = d.getUint16(p + 4); p += hl;
  if (div & 0x8000) throw new Error('This MIDI file uses film timing, which the app cannot read.');
  const out = { tracks: [], bpm: 100, meter: [4, 4], key: null };
  let gotTempo = false, gotMeter = false;
  for (let k = 0; k < nt && p + 8 <= u8.length; k++) {
    const id = tag(), len = d.getUint32(p); p += 4; const end = Math.min(p + len, u8.length);
    if (id !== 'MTrk') { p = end; k--; continue; }
    let t = 0, run = 0, name = ''; const open = {}, byCh = {};
    const vlq = () => { let v = 0, b; do { b = u8[p++]; v = v * 128 + (b & 127); } while (b & 128 && p < end); return v; };
    while (p < end) {
      t += vlq(); let st = u8[p];
      if (st & 128) { p++; if (st < 0xf0) run = st; } else st = run;
      if (st === 0xff) {
        const ty = u8[p++], l = vlq(), q = p; p += l;
        if (ty === 3) name = new TextDecoder().decode(u8.slice(q, q + l)).trim();
        if (ty === 0x51 && !gotTempo) { out.bpm = Math.round(6e7 / (u8[q] * 65536 + u8[q + 1] * 256 + u8[q + 2])); gotTempo = true; }
        if (ty === 0x58 && !gotMeter) { out.meter = [u8[q], 2 ** u8[q + 1]]; gotMeter = true; }
        if (ty === 0x59 && out.key == null) out.key = d.getInt8(q);
      } else if (st === 0xf0 || st === 0xf7) { p += vlq(); }
      else {
        const c = st & 15, op = st >> 4, a = u8[p++], b = (op === 0xc || op === 0xd) ? 0 : u8[p++];
        const key = c * 128 + a;
        if (op === 9 && b) { (open[key] = open[key] || []).push(t); }
        else if (op === 8 || op === 9) {
          const s = open[key] && open[key].shift();
          if (s != null && c !== 9) (byCh[c] = byCh[c] || []).push({ m: a, t: s / div, d: Math.max((t - s) / div, 0.05) });
        }
      }
    }
    p = end;
    for (const c in byCh) out.tracks.push({ name: name || 'Track ' + (out.tracks.length + 1), notes: byCh[c].sort((a, b) => a.t - b.t) });
  }
  out.tracks.forEach(t => { t.avg = t.notes.reduce((s, n) => s + n.m, 0) / t.notes.length; });
  if (!out.tracks.length) throw new Error('No piano notes found in that file.');
  return out;
}
function guessKey(notes) {
  const h = Array(12).fill(0); notes.forEach(n => { h[n.m % 12] += Math.min(n.d, 2); });
  let best = 0, bs = -1;
  for (const f of [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5]) {
    const root = ((f * 7) % 12 + 12) % 12, s = SEMI.reduce((a, i) => a + h[(root + i) % 12], 0);
    if (s > bs + EPS) { bs = s; best = f; }
  }
  return best;
}
/* rightNotes / leftNotes: [{m,t,d}] in quarter beats. Snaps to sixteenths, one line per hand. */
function midiToSong(mid, rightNotes, leftNotes, meta) {
  const fifths = mid.key != null ? mid.key : guessKey([...rightNotes, ...leftNotes]);
  const G = 4, bar = Math.round(mid.meter[0] * 4 / mid.meter[1] * G);
  const all = [...rightNotes, ...leftNotes];
  const first = mid.first != null ? mid.first : Math.floor(Math.min(...all.map(n => Math.round(n.t * G))) / bar) * bar;
  const conv = (notes, hand) => {
    const m = new Map();
    notes.forEach(n => {
      const s = Math.round(n.t * G) - first, e = Math.max(s + 1, Math.round((n.t + n.d) * G) - first);
      const c = m.get(s) || { s, e, ps: new Set() }; c.ps.add(n.m); c.e = Math.max(c.e, e); m.set(s, c);
    });
    const cs = [...m.values()].sort((a, b) => a.s - b.s);
    cs.forEach((c, i) => {
      const nx = cs[i + 1] ? cs[i + 1].s : Math.ceil(c.e / bar) * bar;
      c.e = nx - c.e <= 1 || c.e > nx ? nx : c.e;
      let ps = [...c.ps].sort((a, b) => a - b);
      if (hand === 'R') { const top = ps[ps.length - 1]; ps = ps.filter(p => top - p <= 12).slice(-4); }
      else ps = ps.filter(p => p - ps[0] <= 12).slice(0, 4);
      c.ps = ps;
    });
    return cs;
  };
  const R = conv(rightNotes, 'R'), L = conv(leftNotes, 'L');
  const end = Math.max(1, ...[...R, ...L].map(c => c.e)), nb = Math.ceil(end / bar);
  const sizes = [16, 12, 8, 6, 4, 3, 2, 1];
  const write = (cs, hand) => {
    const evs = [];
    const put = (s, e, ps) => {
      let first = true;
      while (s < e) {
        const lim = Math.min(e, (Math.floor(s / bar) + 1) * bar), room = lim - s;
        const beat = 4 - (s % 4 || 4) || 4;
        let z = sizes.find(v => v <= room && (s % 4 === 0 || v <= beat || v === room && s % 2 === 0)) || 1;
        const ev = { t: s / G, d: z / G, bar: Math.floor(s / bar), hand, rest: !ps, notes: ps ? ps.map(p => spell(p, fifths)) : [], tieIn: !!ps && !first, tieOut: false };
        s += z; first = false; if (ps && s < e) ev.tieOut = true;
        evs.push(ev);
      }
    };
    let at = 0;
    cs.forEach(c => { if (c.s > at) put(at, c.s, null); put(c.s, c.e, c.ps); at = c.e; });
    if (at < nb * bar) put(at, nb * bar, null);
    return evs;
  };
  return { ...meta, key: fifths, meter: mid.meter, bpm: Math.max(30, Math.min(220, mid.bpm)), barLens: Array(nb).fill(bar / G),
    evR: write(R, 'R'), evL: L.length ? write(L, 'L') : [] };
}

if (typeof module !== 'undefined') module.exports = { parsePitch, spell, noteName, keyAlter, buildScore, readMidi, guessKey, midiToSong, midiHz, keyPos, whiteMidi, isBlack };
