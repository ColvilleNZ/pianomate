/* From "what the transcriber heard" to playable sheet music: notes, beats, bars, key and hands. */
const FRAME = 256 / 22050;

/* on, fr: T rows of 88 keys, how likely a key is being struck / is sounding. Gives [{m,t,d,a}] in seconds. */
function hearNotes(on, fr, T, onMin = .42, frMin = .28) {
  const out = [], at = (A, t, k) => k < 0 || k > 87 || t < 0 || t >= T ? 0 : A[t * 88 + k];
  for (let k = 0; k < 88; k++) {
    let end = -1; const starts = [];
    for (let t = 0; t < T; t++) {
      const v = at(on, t, k);
      if (v > onMin && v >= at(on, t - 1, k) && v > at(on, t + 1, k) && v >= at(on, t, k - 1) * .8 && v >= at(on, t, k + 1) * .8) { if (starts.length && t - starts[starts.length - 1].t < 5) { if (v > starts[starts.length - 1].v) starts[starts.length - 1] = { t, v }; } else starts.push({ t, v }); }
    }
    starts.forEach((s, i) => {
      const lim = i + 1 < starts.length ? starts[i + 1].t : T; let t = s.t + 1, low = 0, sum = 0, n = 0;
      while (t < lim && low < 9) { const v = at(fr, t, k); if (v < frMin) low++; else { low = 0; sum += v; n++; } t++; }
      const e = t - low; if (e - s.t < 4 || n < 3) return; out.push({ m: k + 21, t: s.t * FRAME, d: (e - s.t) * FRAME, a: (sum / n + s.v) / 2 });
      s.e = e;
    });
    /* sounds that swell in with no clear strike */
    let run = 0; for (let t = 0; t <= T; t++) {
      const v = at(fr, t, k), inside = starts.some(s => s.e && t >= s.t - 3 && t <= s.e + 3), lead = v > .45 && v > at(fr, t, k - 1) && v > at(fr, t, k + 1);
      if (lead && !inside) run++; else { if (run >= 14) out.push({ m: k + 21, t: (t - run) * FRAME, d: run * FRAME, a: .4 }); run = 0; }
    }
  }
  /* faint overtones sitting on a stronger note */
  const loud = out.map(n => n.a).sort((a, b) => a - b)[Math.floor(out.length * .8)] || 0;
  return out.sort((a, b) => a.t - b.t || a.m - b.m).filter((n, i, A) => {
    if (n.a < loud * (n.d < .3 ? .73 : .64)) return false;
    /* a held note that seems to be struck again, only faintly */
    if (n.a < loud * .84) for (let j = i - 1; j >= 0 && n.t - A[j].t < 2; j--) if (A[j].m === n.m) { if (A[j].t + A[j].d > n.t - .05 && n.a < A[j].a * .85) return false; break; }
    for (let j = i - 1; j >= 0 && n.t - A[j].t < .06; j--) if (ghost(n, A[j])) return false;
    for (let j = i + 1; j < A.length && A[j].t - n.t < .06; j++) if (ghost(n, A[j])) return false; return true;
  });
}
const ghost = (n, o) => [12, 19, 24, 28, 31, 36].includes(n.m - o.m) && n.a < o.a * .8;

/* Beat times in seconds. Copes with a tempo that breathes a little. */
function findBeats(notes) {
  const end = Math.max(...notes.map(n => n.t + n.d)), N = Math.ceil(end / FRAME) + 60, env = new Float32Array(N);
  notes.forEach(n => { const c = n.t / FRAME, w = n.a * (n.m < 52 ? 1.5 : 1) * Math.min(1.6, .6 + n.d * 1.2); for (let i = Math.max(0, Math.floor(c - 4)); i <= c + 5 && i < N; i++) env[i] += w * Math.exp(-((i - c) ** 2) / 4.5); });
  for (let i = 0; i < N; i++) env[i] = Math.sqrt(env[i]);
  const mean = env.reduce((a, b) => a + b, 0) / N, e = env.map(v => v - mean), top = Math.ceil(60 / 42 / FRAME) * 2, ac = new Float32Array(top + 2);
  for (let l = 10; l <= top + 1; l++) { let s = 0; for (let i = l; i < N; i++) s += e[i] * e[i - l]; ac[l] = s / (N - l); }
  let best = 0, per = 50; for (let b = 48; b <= 190; b += .5) { const l = 60 / b / FRAME, g = x => { const i = Math.floor(x); return i + 1 > top ? 0 : ac[i] + (ac[i + 1] - ac[i]) * (x - i); }; const s = (g(l) + .5 * g(2 * l) + .3 * g(l / 2)) * Math.exp(-.5 * (Math.log2(b / 108) / .75) ** 2); if (s > best) { best = s; per = l; } }
  /* best chain of beats through the strong moments */
  const sc = new Float32Array(N), from = new Int32Array(N).fill(-1), sd = Math.sqrt(e.reduce((a, b) => a + b * b, 0) / N) || 1;
  for (let i = 0; i < N; i++) { let m = 0, f = -1; for (let l = Math.round(per * .6); l <= per * 1.6 && l <= i; l++) { const v = sc[i - l] - 120 * Math.log(l / per) ** 2; if (v > m) { m = v; f = i - l; } } sc[i] = env[i] / sd + m; from[i] = f; }
  let p = N - 1; for (let i = Math.max(0, Math.floor(N - per * 1.2)); i < N; i++) if (sc[i] > sc[p]) p = i;
  const b = []; while (p >= 0) { b.push(p * FRAME); p = from[p]; } b.reverse();
  /* smooth out the jitter, then make sure there are beats before the first note and after the last */
  const w = b.map((t, i) => { const a = Math.max(0, i - 2), z = Math.min(b.length - 1, i + 2), k = Math.min(i - a, z - i); let s = 0; for (let j = i - k; j <= i + k; j++) s += b[j]; return s / (2 * k + 1); });
  const g = w.length > 1 ? (w[w.length - 1] - w[0]) / (w.length - 1) : per * FRAME; if (!w.length) w.push(0);
  while (w[0] > notes[0].t - g * .3) w.unshift(w[0] - g); while (w[w.length - 1] < end) w.push(w[w.length - 1] + g); return w;
}
function toBeats(beats) { return t => { let a = 0, z = beats.length - 2; if (z < 0) return 0; while (a < z) { const m = (a + z + 1) >> 1; if (beats[m] <= t) a = m; else z = m - 1; } return a + (t - beats[a]) / (beats[a + 1] - beats[a]); }; }
/* Three or four to a bar, and which beat is number one. */
function findBars(notes, beats) {
  const pos = toBeats(beats), n = beats.length, s = new Float32Array(n), bass = Array(n).fill(0).map(() => []);
  notes.forEach(x => { const p = pos(x.t), b = Math.round(p); if (b < 0 || b >= n || Math.abs(p - b) > .2) return; s[b] += x.a * (.35 + Math.min(1, x.d)) * (x.m < 55 ? 1.6 : .5); if (x.m < 57) bass[b].push(x.m); });
  for (let b = 0; b < n; b++) if (bass[b].length) { let p = b - 1; while (p >= 0 && !bass[p].length) p--; const lo = Math.min(...bass[b]); if (p < 0 || Math.min(...bass[p]) !== lo) s[b] += .35; if (p >= 0 && lo < Math.min(...bass[p])) s[b] += .3; }
  const all = s.reduce((a, b) => a + b, 0) / n || 1; const r = [4, 3].map(m => { const q = Array.from({ length: m }, (_, ph) => { let v = 0, c = 0; for (let b = ph; b < n; b += m) { v += s[b]; c++; } return v / c / all; }); const ph = q.indexOf(Math.max(...q)); return { m, ph, v: q[ph] }; });
  return r[1].v > r[0].v * 1.12 ? { meter: 3, phase: r[1].ph } : { meter: 4, phase: r[0].ph };
}

/* src: {n:[[m,t,d,a]], beats, meter, phase}. opt: what the player chose. Gives a song. */
function arrange(src, opt, meta) {
  const o = { level: 'simple', mul: 1, shift: 0, meter: src.meter, easy: false, grid: 4, ...opt };
  let bt = src.beats, ph = src.phase; if (o.mul === 2) { bt = bt.flatMap((t, i) => i + 1 < bt.length ? [t, (t + bt[i + 1]) / 2] : [t]); ph *= 2; } if (o.mul === .5) { bt = bt.filter((_, i) => i % 2 === ph % 2); ph = Math.floor(ph / 2); }
  const pos = toBeats(bt), M = o.meter, base = (((ph + o.shift) % M) + M) % M - M, G = o.grid;
  let ns = src.n.map(([m, t, d, a]) => { const b = pos(t) - base, e = pos(t + d) - base, q = Math.round(b * G); return { m, q, e: Math.max(q + 1, Math.round(e * G)), a }; });
  const seen = new Map(); ns.forEach(n => { const k = n.q + ':' + n.m, z = seen.get(k); if (!z || z.a < n.a) seen.set(k, n); }); ns = [...seen.values()].sort((a, b) => a.q - b.q || a.m - b.m);
  /* the quiet valley between the hands */
  const h = new Float32Array(128); ns.forEach(n => { h[n.m] += n.a; }); let cut = 60, bv = Infinity; for (let c = 53; c <= 67; c++) { let v = Math.abs(c - 60) * .02 * ns.length / 10; for (let k = -3; k < 3; k++) v += h[c + k]; if (v < bv) { bv = v; cut = c; } }
  let R = ns.filter(n => n.m >= cut), L = ns.filter(n => n.m < cut); if (!R.length) { R = L; L = []; }
  const groups = A => { const g = new Map(); A.forEach(n => { if (!g.has(n.q)) g.set(n.q, []); g.get(n.q).push(n); }); return [...g.values()]; };
  /* a tune that dips below the split: top note of the moment, close to the tune, with a bass note under it */
  const dips = new Set(groups(L).map(g => g[g.length - 1]).filter(n => n.m >= cut - 6 && !R.some(r => r.q <= n.q && r.e > n.q + 1) && R.some(r => Math.abs(r.q - n.q) <= G && Math.abs(r.m - n.m) <= 7) && L.some(b => b.m <= n.m - 5 && b.q <= n.q && b.e > n.q)));
  if (dips.size) { R = [...R, ...dips].sort((a, b) => a.q - b.q || a.m - b.m); L = L.filter(n => !dips.has(n)); }
  if (o.level !== 'full') {
    /* the tune: the top line, without the accompaniment tucked underneath */
    let line = groups(R).map(g => { const mx = Math.max(...g.map(n => n.a)); return g.filter(n => n.a >= mx * .6).pop(); });
    line = line.filter((n, i) => { for (let j = i - 1; j >= 0 && n.q - line[j].q < 16; j--) if (line[j].m > n.m + 2 && line[j].e > n.q + 1 && line[j].a > n.a * .8) return false; const near = line.slice(Math.max(0, i - 3), i + 4).map(z => z.m).sort((a, b) => a - b), md = near[near.length >> 1]; return Math.abs(n.m - md) <= 16; });
    R = line; const W = o.level === 'tune' ? 0 : G; const by = new Map(); if (W) L.forEach(n => { const k = Math.floor(n.q / W), z = by.get(k); if (!z || n.q < z.q || (n.q === z.q && n.m < z.m)) by.set(k, n); }); L = [...by.values()].sort((a, b) => a.q - b.q);
  } else { const mx = A => groups(A).flatMap(g => { const t = Math.max(...g.map(n => n.a)); return g.filter(n => n.a > t * .55); }); R = mx(R); L = mx(L); }
  let fifths = guessKey([...R, ...L].map(n => ({ m: n.m, d: (n.e - n.q) / G }))), tr = 0;
  const norm = f => { f = ((f % 12) + 12) % 12; return f > 6 ? f - 12 : f; };
  if (o.easy && Math.abs(fifths) > 1) { for (const s of [1, -1, 2, -2, 3, -3, 4, -4, 5, -5]) if (Math.abs(norm(fifths + 7 * s)) <= 1) { tr = s; fifths = norm(fifths + 7 * s); break; } }
  const med = A => A.map(n => n.m).sort((a, b) => a - b)[A.length >> 1], up = R.length ? (med(R) + tr > 80 ? -12 : med(R) + tr < 58 ? 12 : 0) : 0;
  const out = (A, s, lo, hi) => A.map(n => { let m = n.m + s; while (m < lo) m += 12; while (m > hi) m -= 12; return { m, t: n.q / G, d: (n.e - n.q) / G * .98 }; });
  const iv = bt.slice(1).map((t, i) => t - bt[i]).sort((a, b) => a - b), bpm = Math.round(60 / (iv[iv.length >> 1] || .5));
  const r = out(R, tr + up, 48, 96), l = out(L, tr, 33, 71), first = Math.floor(Math.min(...[...r, ...l].map(n => n.t)) / M) * M, gone = new Set(o.cut || []);
  const keep = A => A.map(n => ({ ...n, t: n.t - first })).filter(n => !gone.has(Math.round(n.t * 4) + ':' + n.m)), r2 = keep(r), l2 = keep(l);
  /* a note at zero would be lost if every early note went, so the first bar stays put */
  return midiToSong({ meter: [M, 4], bpm, key: fifths, first: 0 }, r2.length ? r2 : r, l2, meta);
}
if (typeof module !== 'undefined') { const Mu = require('./music.js'); globalThis.guessKey = Mu.guessKey; globalThis.midiToSong = Mu.midiToSong; module.exports = { hearNotes, findBeats, findBars, toBeats, arrange }; }
