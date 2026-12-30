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

const midiFreq = m => 440 * Math.pow(2, (m - 69) / 12);

class PianoEar {
  constructor(sampleRate, opts = {}) {
    this.sr = sampleRate; this.cents = opts.cents || 0; this.gate = opts.gate || 0.004;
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
        this.loud = Math.max(this.loud, p); this.lastOn = at; this.pending = { at, prevAt: this.pending ? this.pending.at : null };
        this.onStrike(at / this.sr);
      }
    }
    if (this.pending) {
      const low = this.expected.some(x => x < 52), need = low ? 6144 : 4096;
      if (n - this.pending.at >= need * this.sr / 44100) this.analyse(n - this.pending.at);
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
    for (const g of got) this.onNote({ midi: g.midi, t: at / this.sr, cents: g.cents, strength: g.s });
  }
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
if (typeof module !== 'undefined') module.exports = { PianoEar, FFT };
