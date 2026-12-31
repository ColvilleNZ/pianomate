/* The ear. Feed it microphone samples, it calls onNote with the piano keys it hears being struck.
   How it works: spot the moment of a new strike, compare the sound just after with the sound just
   before so ringing notes are ignored, then look for the pattern of harmonics each key makes.
   It is told which notes are expected next, which helps with chords, but it must still find them. */
class FFT {
  constructor(n) {
    this.n = n; this.re = new Float32Array(n); this.im = new Float32Array(n);
    this.cos = new Float32Array(n / 2); this.sin = new Float32Array(n / 2); this.win = new Float32Array(n); this.rev = new Uint32Array(n);
    for (let i = 0; i < n / 2; i++) { this.cos[i] = Math.cos(2 * Math.PI * i / n); this.sin[i] = Math.sin(2 * Math.PI * i / n); }
    const bits = Math.log2(n);
    for (let i = 0; i < n; i++) { this.win[i] = .5 - .5 * Math.cos(2 * Math.PI * i / n); let r = 0; for (let b = 0; b < bits; b++) if (i >> b & 1) r |= 1 << (bits - 1 - b); this.rev[i] = r; }
  }
  /* magnitude spectrum of get(i), i in [0, len), windowed over len and zero padded */
  mag(get, len, out) {
    const { n, re, im, cos, sin, rev } = this;
    re.fill(0); im.fill(0);
    for (let i = 0; i < len; i++) re[rev[i]] = get(i) * (.5 - .5 * Math.cos(2 * Math.PI * i / len));
    for (let s = 2; s <= n; s *= 2) {
      const h = s / 2, k = n / s;
      for (let i = 0; i < n; i += s) for (let j = 0; j < h; j++) {
        const a = i + j, b = a + h, c = cos[j * k], d = sin[j * k];
        const tr = re[b] * c + im[b] * d, ti = im[b] * c - re[b] * d;
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
      }
    }
    const g = 4 / len;
    for (let i = 0; i < n / 2; i++) out[i] = Math.hypot(re[i], im[i]) * g;
    return out;
  }
}

/* Tells a struck string from a voice. Learned from thousands of notes on a recorded piano with people talking
   over the top, tested on voices it had never heard. Above 0 means more likely a piano. */
const EARS = {"mu":[0.974,3.0724,2.7185,2.0643,-0.1955,1.6775,0.061,1.9718,-1.9827,-0.3516,-0.0389,1.3625,3.3035],"sd":[0.9553,0.9218,0.9724,1.6396,0.8137,1.2823,0.6823,2.1185,1.5875,0.7798,0.7426,0.6911,1.2701],"a":[[0.013,-0.099,0.411,0.339,0.148,0.106,0.118,-0.274,-0.116,0.659,1.476,-0.26,-0.154],[-1.048,-0.525,-0.89,-0.185,0.701,-0.593,-0.284,-0.082,-0.104,0.165,0.972,0.192,-0.101],[-0.136,-0.259,-0.38,-0.129,-1.146,0.311,-0.554,0.125,-0.442,-0.352,-0.443,0.337,0.214],[0.328,-0.119,-0.269,-0.3,0.199,-0.754,0.147,0.263,0.986,0.433,0.759,0.357,0.063],[0.119,0.139,-0.16,0.061,-0.529,-0.376,-0.092,-0.177,-1.009,0.929,1.093,-0.362,-0.18],[-0.875,0.073,0.645,-0.133,0.058,-1.49,-0.161,0.19,0.202,-0.185,0.823,0.178,0.082],[-0.956,-0.445,-0.787,-0.883,0.252,-0.036,-0.088,-0.011,0.401,0.105,-0.41,0.098,0.498],[0.038,-0.063,-0.587,-0.109,0.259,0.057,0.033,0.234,0.692,0.441,3.339,0.01,0.106],[-0.066,-0.522,0.197,-0.41,0.584,-0.19,-0.078,0.48,0.513,0.756,-1.657,0.212,-0.203],[0.513,-0.919,-0.147,-0.675,0.893,-0.28,-0.155,-0.114,-0.725,-0.449,-0.423,0.441,0.03],[-0.594,-0.847,-0.247,-0.179,-0.4,-0.444,0.315,0.55,0.376,0.292,-0.34,0.139,-0.262],[0.456,0.173,-0.159,0.283,-0.952,0.446,0.966,-0.528,0.096,-0.665,-0.115,-0.331,-0.092],[-0.167,-0.022,0.014,-0.746,2.136,-0.437,0.064,0.171,0.144,0.073,0.205,0.036,-0.037],[-0.915,-0.75,0.02,-0.401,0.859,0.361,-0.038,-0.255,-0.2,0.743,-1.103,0.46,-0.081],[-0.416,-0.031,0.147,-1.64,-1.709,0.081,-0.0,0.45,-0.085,-0.423,0.281,-0.177,0.01],[-0.129,0.199,-0.185,-0.082,0.053,0.165,0.024,0.171,0.909,1.146,-2.538,-0.104,0.022],[0.508,0.684,-0.058,0.042,0.104,-0.544,1.353,0.204,0.308,-0.391,-0.731,-0.059,-0.206],[0.359,0.016,-0.088,-0.334,-0.272,0.328,-0.012,0.438,-0.603,1.296,-0.606,0.017,-1.525]],"b":[-1.885,-1.276,1.983,0.902,0.148,-1.274,-1.071,0.928,-3.182,-0.773,-1.6,0.13,-1.02,0.498,-1.436,-1.655,1.091,1.186],"c":[1.414,1.323,-1.86,2.108,-1.457,-1.732,1.286,-2.385,2.287,-1.383,1.184,-0.934,-1.943,1.877,-2.633,-2.979,-0.973,-1.364],"d":-2.729};
function pianoLike(t) {
  const c = (v, m) => Math.max(-m, Math.min(m, v)), x = [Math.min(Math.abs(t[0]), 80) / 20, Math.log1p(t[1]), Math.log1p(t[2]), c(t[3], 7), c(t[4], 3), c(t[5], 5), c(t[6], 2), c(t[7], 8), c(t[8], 7), c(t[9], 5), (t[10] - 60) / 12, c(t[11], 4), Math.log1p(Math.abs(t[12]))].map((v, i) => (v - EARS.mu[i]) / EARS.sd[i]);
  return EARS.d + EARS.a.reduce((s, w, i) => s + EARS.c[i] * Math.tanh(EARS.b[i] + w.reduce((p, v, j) => p + v * x[j], 0)), 0);
}

const midiFreq = m => 440 * Math.pow(2, (m - 69) / 12);

class PianoEar {
  constructor(sampleRate, opts = {}) {
    this.sr = sampleRate; this.cents = opts.cents || 0; this.tuned = opts.tuned || { all: 0, n: 0, keys: {} }; this.recent = []; this.talk = 0; this.sureAt = -9; this.hist = {}; this.heardAt = {}; this.gate = opts.gate || 0.004;
    this.hop = 512; this.size = 1 << 16; this.buf = new Float32Array(this.size); this.n = 0; this.nextHop = 2048;
    this.f1 = new FFT(2048); this.f2 = new FFT(16384);
    this.prev = [new Float32Array(1024), new Float32Array(1024), new Float32Array(1024)]; this.flux = [];
    this.pending = null; this.lastOn = -1e9; this.expected = []; this.level = 0; this.onNote = () => {}; this.onStrike = () => {};
    this.post = new Float32Array(8192); this.pre = new Float32Array(8192); this.diff = new Float32Array(8192);
  }
  setExpected(ms) { this.expected = ms; }
  at(i) { return i < 0 ? 0 : this.buf[i & (this.size - 1)]; }
  push(block) {
    for (let i = 0; i < block.length; i++) {
      this.buf[this.n & (this.size - 1)] = block[i]; this.n++;
      if (this.n >= this.nextHop) { this.nextHop += this.hop; this.step(); }
    }
  }
  step() {
    const n = this.n, L = 2048, cur = this.prev.pop();
    let e = 0; for (let i = n - 1024; i < n; i++) { const v = this.at(i); e += v * v; } this.level = Math.sqrt(e / 1024);
    this.f1.mag(i => this.at(n - L + i), L, cur);
    const old = this.prev[1], hz = this.sr / L, a = Math.ceil(60 / hz), b = Math.floor(4000 / hz);
    let f = 0; for (let k = a; k < b; k++) { const d = Math.sqrt(cur[k]) - Math.sqrt(old[k]); if (d > 0) f += d; }
    this.prev.unshift(cur);
    const F = this.flux; F.push(f); if (F.length > 40) F.shift();
    const sorted = F.slice(0, -1).sort((x, y) => x - y), med = sorted[sorted.length >> 1] || 0;
    const m = F.length;
    this.loud = (this.loud || 0) * 0.985; this.sinceStrike = (n - this.lastOn) / this.sr;
    /* a strike is a local peak in how much new sound arrives */
    if (m > 3) {
      const p = F[m - 2], peak = p >= F[m - 1] && p > F[m - 3] && p > med * 1.8 + 0.16 && this.level > this.gate
        /* the wobble just after a loud strike is not another strike */
        && p > (this.sinceStrike < 0.4 ? 0.3 : 0.12) * this.loud;
      const at = n - this.hop - 1300;
      if (peak && at - this.lastOn > 0.055 * this.sr) {
        if (this.pending) this.analyse(n - this.pending.at);
        this.loud = Math.max(this.loud, p); this.lastOn = at; this.hit = p; this.calm = med; this.pending = { at, prevAt: this.pending ? this.pending.at : null };
        this.onStrike(at / this.sr);
      }
    }
    if (this.pending) {
      const low = this.expected.some(x => x < 52), need = low ? 6144 : 4096;
      if (n - this.pending.at >= need * this.sr / 44100) this.analyse(n - this.pending.at);
    }
    if (this.expected.length && this.level > this.gate) this.watch();
  }
  /* a note that sits on another one's overtones needs a lot more proof, or a key left out of a chord would get ticked */
  hides(m, others) { return others.some(q => [12, 19, 24, 28, 31].includes(m - q)) ? 4 : others.length ? 1 : 0; }
  /* no piano for a few seconds but plenty of talking: ask for better proof before believing a note */
  doubt(at) { return 4.5 * this.talk * Math.max(0, Math.min(1, (at / this.sr - this.sureAt - 2) / 2)); }
  /* Loud talking can hide the moment of a strike. So also watch the exact pitches the music is waiting for. */
  tone(hz, from, L) { const k = 6 * Math.PI * hz / this.sr, c = Math.cos(k), d = Math.sin(k); let x = 1, y = 0, a = 0, b = 0; for (let i = 0; i < L; i += 3) { const v = this.at(from + i) * this.han(i, L); a += v * x; b += v * y; const t = x * c - y * d; y = x * d + y * c; x = t; } return Math.hypot(a, b) / L * 12; }
  watch() {
    const L = Math.round(2048 * this.sr / 44100), lag = Math.round(5632 / this.hop * this.sr / 44100), hops = Math.round(L / this.hop);
    for (const m of this.expected.slice(0, 5)) {
      const f = midiFreq(m) * Math.pow(2, (this.cents + this.offset(m)) / 1200), w = this.hist[m] || (this.hist[m] = { n: 0, a: [] }); if (w.n !== this.n - this.hop) w.a = []; w.n = this.n;
      w.a.push([1, 2, 3].reduce((q, h) => q + Math.sqrt(this.tone(f * h * Math.sqrt(1 + .0004 * h * h), this.n - L, L)), 0)); if (w.a.length > lag + hops + 3) w.a.shift();
      const N = w.a.length; if (N < lag + hops + 2 || this.n / this.sr - (this.heardAt[m] || -9) < .3) continue;
      /* how much louder this key is just after each moment than just before it */
      const up = i => w.a[i] / (w.a[i - hops - 1] + .004), i = N - 1 - lag + hops, here = up(i); if (here < 1.3 || here < up(i - 1) || here < up(i + 1)) continue;
      const at = this.n - lag * this.hop, len = Math.round(5632 * this.sr / 44100); this.hit ??= 0; this.calm ??= 0;
      const t = this.traits(m, at, len), v = pianoLike(this.shift(t, this.offset(m))); if (this.onWatch) this.onWatch(m, v, at / this.sr);
      if (v > .5 + this.doubt(at) * .6 + this.hides(m, Object.keys(this.heardAt).filter(q => Math.abs(this.heardAt[q] - at / this.sr) < .15))) { this.heardAt[m] = at / this.sr; if (v > 1.5) this.sureAt = at / this.sr; this.onNote({ midi: m, t: at / this.sr, cents: t[0], strength: .5 }); }
    }
  }
  analyse(have) {
    const { at } = this.pending; this.pending = null;
    const len = Math.min(have, Math.round(6144 * this.sr / 44100));
    if (len < 1500) return;
    this.f2.mag(i => this.at(at + i), len, this.post);
    const gap = Math.round(0.012 * this.sr);
    this.f2.mag(i => this.at(at - gap - len + i), len, this.pre);
    const D = this.diff; let max = 0, all = 0;
    for (let k = 0; k < D.length; k++) { D[k] = Math.max(0, this.post[k] - this.pre[k] * 0.9); if (D[k] > max) max = D[k]; if (this.post[k] > all) all = this.post[k]; }
    if (max < this.gate * 0.35 || max < all * 0.12) return;
    this.top = max;
    /* a key being let go also disturbs the sound: a real strike makes that note louder than it was */
    const tune = Math.pow(2, this.cents / 1200), sum = (S, m) => [1, 2, 3].reduce((a, h) => a + this.peak(S, midiFreq(m) * tune * h, .025).v, 0);
    const got = this.identify(D, len).filter(g => sum(this.post, g.midi) > sum(this.pre, g.midi) * 1.05);
    if (this.onCand) { for (const m of this.expected) if (!got.some(g => g.midi === m)) this.onCand(m, this.traits(m, at, len), at / this.sr, true); got.forEach(g => this.onCand(g.midi, this.traits(g.midi, at, len), at / this.sr, false)); }
    /* keep the piano, drop the voices. What the music expects needs less proof than a surprise, and surprises need more when people are talking */
    const out = [];
    for (const g of got) {
      const t = this.traits(g.midi, at, len), off = this.offset(g.midi), exp = this.expected.includes(g.midi); let v = pianoLike(this.shift(t, off));
      if (this.tuned.n < 6) v = Math.max(v, pianoLike(this.shift(t, t[0])) - .5);   /* not tuned to this piano yet, so don't judge the pitch */
      if (v > (exp ? -2.2 + this.doubt(at) : -1 + 2.5 * this.talk)) { out.push({ ...g, sure: v }); if (v > 1.5) this.sureAt = at / this.sr; }
      if (exp || !this.expected.length) this.learnTune(g.midi, t);
      if (!exp) this.talk = this.talk * .8 + (v < 0 ? .2 : 0);
    }
    for (const m of this.expected) if (!out.some(g => g.midi === m) && sum(this.post, m) > sum(this.pre, m) * 1.05) { const t = this.traits(m, at, len), v = pianoLike(this.shift(t, this.offset(m))); if (v > 1 + this.doubt(at) * .5 + this.hides(m, out.map(g => g.midi))) out.push({ midi: m, s: .5, cents: t[0], sure: v }); }
    for (const g of out) { this.heardAt[g.midi] = at / this.sr; this.onNote({ midi: g.midi, t: at / this.sr, cents: g.cents, strength: g.s }); }
  }
  /* Tuning. Steady, certain notes show how far this piano is from standard, as a whole and key by key. */
  offset(m) { const k = this.tuned.keys[m]; return this.tuned.all + (k ? k[1] * k[0] / (k[0] + 3) : 0); }
  retune() { this.tuned = { all: 0, n: 0, keys: {} }; this.recent = []; }
  shift(t, off) { const u = t.slice(); u[0] -= off; u[12] -= off; return u; }
  learnTune(m, t) {
    if (t[1] > 9 || t[2] > 12 || Math.abs(t[0]) > 60 || pianoLike(this.shift(t, t[0])) < 2.5) return;
    const T = this.tuned, R = this.recent; R.push(t[0]); if (R.length > 16) R.shift();
    const s = [...R].sort((a, b) => a - b), mid = s[s.length >> 1]; if (R.length < 6 || s[Math.floor(s.length * .75)] - s[Math.floor(s.length * .25)] > 22) return;
    if (T.n >= 6 && R.length > 7 && Math.abs(mid - T.all) > 15) { T.n = 0; T.keys = {}; }   /* a different piano */
    T.all = T.n < 6 ? mid : T.all + (mid - T.all) * .08; T.n = Math.min(999, T.n + (T.n ? 1 : 6));
    const k = T.keys[m] || (T.keys[m] = [0, 0]), d = Math.max(-25, Math.min(25, t[0] - T.all)); k[0] = Math.min(12, k[0] + 1); k[1] += (d - k[1]) / k[0];
    if (this.onTune) this.onTune(T);
  }
  /* What a sound is like at one key's harmonics. A struck string starts all at once, holds a dead steady
     pitch and then fades. A voice slides, swells, and sits between the keys. */
  traits(m, at, len) {
    const L = Math.round(2048 * this.sr / 44100), hop = Math.round(341 * this.sr / 44100), J = Math.max(3, Math.min(13, Math.floor((len - L) / hop) + 1)), f = midiFreq(m) * Math.pow(2, this.cents / 1200), k = 2 * Math.PI / this.sr;
    const look = (hz, from) => { let a = 0, b = 0; const c = Math.cos(2 * k * hz), d = Math.sin(2 * k * hz); let x = 1, y = 0; for (let i = 0; i < L; i += 2) { const v = this.at(from + i) * this.han(i, L); a += v * x; b -= v * y; const t = x * c - y * d; y = x * d + y * c; x = t; } return [a / L * 8, b / L * 8]; };
    let W = 0, off = 0, jit = 0, rise = 0, fade = 0, between = 0, on = 0, pw = 0, pre0 = 0; const devs = [], ws = [], amps = [];
    for (let h = 1; h <= 6; h++) {
      const hz = f * h * Math.sqrt(1 + .0004 * h * h); if (hz > 4500) break;
      const c = []; for (let j = 0; j < J; j++) c.push(look(hz, at + j * hop)); const a = c.map(z => Math.hypot(z[0], z[1])), mean = a.reduce((p, q) => p + q) / J, w = Math.sqrt(mean) + 1e-9;
      const p1 = look(hz, at - L - Math.round(.004 * this.sr)), pre = Math.hypot(p1[0], p1[1]), q = look(hz + f / 2, at + ((J / 2) | 0) * hop);
      const d = []; for (let j = 2; j < J; j++) { const u = c[j - 1], v = c[j]; let ph = Math.atan2(v[1] * u[0] - v[0] * u[1], v[0] * u[0] + v[1] * u[1]); /* look() restarts its own phase each time, so put the hop back */ ph -= 2 * Math.PI * ((hz * hop / this.sr) % 1); ph -= 2 * Math.PI * Math.round(ph / (2 * Math.PI)); d.push(1200 * Math.log2(Math.max(.5, 1 + ph / (2 * Math.PI) * this.sr / hop / hz))); }
      const md = d.reduce((x, y) => x + y, 0) / d.length, sd = Math.sqrt(d.reduce((x, y) => x + (y - md) ** 2, 0) / d.length);
      W += w; off += w * md; jit += w * Math.min(sd, 150); devs.push(md); ws.push(w); amps.push(mean); rise += w * Math.log((mean + 1e-6) / (pre + 1e-6)); fade += w * Math.log((a[J - 1] + 1e-6) / (a[Math.min(2, J - 2)] + 1e-6)); between += w * Math.log((mean + 1e-6) / (Math.hypot(q[0], q[1]) + 1e-6)); if (h === 1) { on = Math.log((a[2] + 1e-6) / (a[0] + 1e-6)); pre0 = Math.log((mean + 1e-6) / (pre + 1e-6)); }
      pw += mean * mean;
    }
    off /= W; const spread = devs.reduce((p, d, i) => p + ws[i] * Math.min(150, Math.abs(d - off)), 0) / W; let e = 0; for (let i = 0; i < J * hop + L - hop; i++) e += this.at(at + i) ** 2; e /= J * hop + L - hop;
    return [off, jit / W, spread, rise / W, fade / W, between / W, on, pre0, Math.log(pw / 2 / (e + 1e-9) + 1e-3), Math.log(amps[0] / (Math.max(...amps) + 1e-9) + 1e-3), m, Math.log(this.hit / (this.calm + .05)), devs[0], Math.log(this.top + 1e-6)];
  }
  han(i, L) { if (!this.hw || this.hw.length !== L) { this.hw = new Float32Array(L); for (let j = 0; j < L; j++) this.hw[j] = .5 - .5 * Math.cos(2 * Math.PI * j / L); } return this.hw[i]; }
  peak(S, hz, tol) {
    const bin = this.sr / 16384, a = Math.max(1, Math.floor(hz * (1 - tol) / bin)), b = Math.ceil(hz * (1 + tol) / bin);
    let v = 0, k = a; for (let i = a; i <= b && i < S.length; i++) if (S[i] > v) { v = S[i]; k = i; }
    const loc = v > 0 && k > a - 1 && S[k] >= (S[k - 1] || 0) && S[k] >= (S[k + 1] || 0);
    return { v, k, loc };
  }
  identify(D, len) {
    const S = Float32Array.from(D), bin = this.sr / 16384, tune = Math.pow(2, this.cents / 1200);
    const hzOf = m => 440 * Math.pow(2, (m - 69) / 12) * tune;
    const exp = new Set(this.expected), width = Math.ceil(2.1 * this.sr / len / bin);
    const tol1 = f => Math.min(.029, Math.max(.022, 6 / f));  /* low notes wobble a little in the first moment */
    const W = [1, .95, .8, .65, .5, .42, .35, .3];
    const score = m => {
      const f = hzOf(m); let s = 0, have = 0, w = 0;
      for (let h = 1; h <= 8; h++) {
        const fh = f * h * Math.sqrt(1 + 0.0004 * h * h); if (fh > 5200) break;
        const p = this.peak(S, fh, h === 1 ? tol1(f) : 0.022), v = p.loc ? Math.sqrt(p.v) : 0;
        s += v * W[h - 1]; w += W[h - 1]; if (h <= 3 && v > 0) have |= 1 << (h - 1);
      }
      if (!(have & 1)) s *= m < 48 && (have & 6) === 6 ? .8 : .35;
      else if (!(have & 2) && m < 84) s *= .7;
      return s / Math.sqrt(w);
    };
    const remove = m => {
      const f = hzOf(m), env = [];
      for (let h = 1; h <= 16; h++) env.push(this.peak(S, f * h * Math.sqrt(1 + 0.0004 * h * h), h === 1 ? tol1(f) : 0.022));
      env.forEach((p, i) => {
        if (!p.v) return;
        /* keep any part of a harmonic that is louder than its neighbours suggest: another note may live there */
        const a = env[i - 1], b = env[i + 1];
        const smooth = i === 0 ? p.v : Math.min(p.v, 1.3 * Math.max(b ? b.v : 0, ((a ? a.v : 0) + (b ? b.v : 0)) / 2));
        const keep = (p.v - smooth) / p.v;
        for (let k = p.k - width; k <= p.k + width; k++) if (k > 0 && k < S.length) S[k] *= keep;
      });
    };
    const out = []; let first = 0, skip = 0; const orig = this.expected.length || 1;
    const total = D.reduce((a, v) => a + v, 0);
    for (let r = 0; r < orig + 2; r++) {
      let bm = -1, bs = 0;
      for (let m = 33; m <= 96; m++) { let s = score(m); if (exp.has(m) && !out.some(o => o.midi === m)) s *= 1.18; if (out.some(o => o.midi === m)) s = 0; if (s > bs) { bs = s; bm = m; } }
      if (bm < 0) break;
      if (!r) first = bs;
      if (bs < first * (exp.has(bm) ? .3 : .55)) break;
      const p = this.peak(D, hzOf(bm), 0.03);
      /* a note nobody expected has to be plainly there, not a smudge left by a released key */
      if (!exp.has(bm) && r && p.v < this.top * (bm < 50 ? .1 : .22)) { remove(bm); if (++skip > 2) break; r--; continue; }
      if (!r) { /* a knock or a voice hiss has no clear harmonics */
        let hsum = 0; for (let h = 1; h <= 10; h++) { const q = this.peak(D, hzOf(bm) * h, 0.022); for (let k = q.k - width; k <= q.k + width; k++) hsum += D[k] || 0; }
        this.purity = hsum / total; if (this.purity < 0.16) return [];
      }
      const kf = p.k + (() => { const a = D[p.k - 1] || 0, b = D[p.k], c = D[p.k + 1] || 0, d = a - 2 * b + c; return d ? .5 * (a - c) / d : 0; })();
      out.push({ midi: bm, s: bs / first, cents: 1200 * Math.log2(kf * bin / hzOf(bm)) });
      remove(bm);
    }
    /* expected notes hidden under another note's harmonics: look for them in the untouched sound */
    const found = new Set(out.map(o => o.midi));
    const top = Math.max(...out.map(o => this.peak(D, hzOf(o.midi), .022).v), 0);
    for (const m of exp) if (!found.has(m) && out.length) {
      const f = hzOf(m), a = this.peak(D, f, tol1(f)), b = this.peak(D, 2 * f, .02), c = this.peak(D, 3 * f, .02);
      const lowerOct = out.some(o => o.midi < m && [12, 19, 24, 28, 31].includes(m - o.midi));
      const thr = lowerOct ? .25 : .1;
      if (a.loc && (b.loc || c.loc) && a.v > this.peak(this.post, f, tol1(f)).v * .15 && a.v > top * thr && (b.v > a.v * .04 || c.v > a.v * .04)) { out.push({ midi: m, s: a.v / top, cents: 0 }); found.add(m); }
    }
    /* drop unexpected picks that are only overtones of something already found */
    if (!exp.size) return out.slice(0, 1);
    return out.filter(o => exp.has(o.midi) || !out.some(q => q !== o && (exp.has(q.midi) || q.s > o.s) && [12, 19, 24, 28, 31, 36].includes(Math.abs(o.midi - q.midi))));
  }
}
if (typeof module !== 'undefined') module.exports = { PianoEar, FFT, pianoLike };
