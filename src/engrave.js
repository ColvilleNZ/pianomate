/* Draws a score as SVG sheet music. sp is the gap between two stave lines, in pixels. */
function engrave(score, width, sp, opt = {}) {
  const hasL = !!score.L.length, f = v => Math.round(v * 10) / 10;
  const glyph = (g, x, y, cls = '', k = 1) => `<path class="${cls}" d="${GLYPHS[g].d}" transform="translate(${f(x)} ${f(y)}) scale(${(sp / 250 * k).toFixed(4)} ${(-sp / 250 * k).toFixed(4)})"/>`;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const REF = { R: { top: 38, mid: 34 }, L: { top: 26, mid: 22 } };
  /* room needed above, between and below the staves */
  const ext = H => { let lo = 99, hi = -99; H.forEach(e => e.notes.forEach(n => { lo = Math.min(lo, n.dia); hi = Math.max(hi, n.dia); })); return [lo, hi]; };
  const [rLo, rHi] = ext(score.R), [lLo, lHi] = ext(score.L);
  const above = Math.max(3.6, (rHi - 38) / 2 + 3.4) * sp;
  const gap = Math.max(6.4, 3.2 + Math.max(0, (30 - rLo) / 2) + Math.max(0, (lHi - 26) / 2) + 1.4) * sp;
  const bTop = above + 4 * sp + gap, below = Math.max(3.4, hasL ? (18 - lLo) / 2 + 3.2 : (30 - rLo) / 2 + 2.4) * sp;
  const sysH = (hasL ? bTop + 4 * sp : above + 4 * sp) + below;
  const yOf = (n, H, y0) => y0 + (H === 'R' ? above : bTop) + (REF[H].top - n.dia) * .5 * sp;

  /* accidentals: which need drawing */
  for (const H of ['R', 'L']) {
    let bar = -1, st = {};
    for (const ev of score[H]) { if (ev.bar !== bar) { bar = ev.bar; st = {}; }
      ev.notes.forEach(n => { const cur = st[n.dia] ?? keyAlter(n.letter, score.fifths); n.showAcc = !ev.tieIn && n.alter !== cur; if (!ev.tieIn) st[n.dia] = n.alter; }); }
  }
  /* columns in each bar */
  const evs = [...score.R, ...score.L];
  const bars = score.bars.map(b => {
    const inb = evs.filter(e => e.bar === b.i), ts = [...new Set(inb.map(e => Math.round(e.t * 1000)))].sort((a, c) => a - c);
    const cols = ts.map((k, i) => {
      const t = k / 1000, nt = i + 1 < ts.length ? ts[i + 1] / 1000 : b.t + b.len;
      const acc = Math.max(0, ...inb.filter(e => Math.abs(e.t - t) < .002).map(e => e.notes.filter(n => n.showAcc).length ? 1 : 0));
      return { t, pre: acc * 1.15 * sp, w: (2.5 + 1.15 * Math.max(0, Math.log2((nt - t) / .25))) * sp };
    });
    return { b, cols, w: 1.5 * sp + cols.reduce((s, c) => s + c.pre + c.w, 0) };
  });
  const nk = Math.abs(score.fifths), head = first => (4.1 + nk * .95 + (first ? 2.5 : .5)) * sp, mx = 6;
  const systems = []; let cur = [], cw = 0;
  bars.forEach(b => { const lim = width - 2 * mx - head(!systems.length); if (cur.length && cw + b.w > lim) { systems.push(cur); cur = []; cw = 0; } cur.push(b); cw += b.w; });
  if (cur.length) systems.push(cur);

  let out = ''; const colPos = [], barBox = []; let y0 = 0;
  systems.forEach((sys, si) => {
    const x0 = mx, hw = head(!si), nat = sys.reduce((s, b) => s + b.w, 0), room = width - 2 * mx - hw;
    const k = si === systems.length - 1 ? Math.min(room / nat, 1.45) : room / nat, xEnd = x0 + hw + nat * k;
    const lines = top => [0, 1, 2, 3, 4].map(i => `<path class="ln" d="M${x0} ${f(top + i * sp)}H${f(xEnd)}"/>`).join('');
    const tT = y0 + above, tB = y0 + bTop, yBot = hasL ? tB + 4 * sp : tT + 4 * sp;
    let g = '', back = '';
    g += lines(tT) + (hasL ? lines(tB) : '') + `<path class="bl" d="M${x0} ${f(tT)}V${f(yBot)}"/>`;
    g += glyph('gclef', x0 + .5 * sp, tT + 3 * sp, 'sym') + (hasL ? glyph('fclef', x0 + .5 * sp, tB + sp, 'sym') : '');
    const kx = x0 + 3.5 * sp, sh = [38, 35, 39, 36, 33, 37, 34], fl = [34, 37, 33, 36, 32, 35, 31];
    for (let i = 0; i < nk; i++) { const d = (score.fifths > 0 ? sh : fl)[i], gl = score.fifths > 0 ? 'sharp' : 'flat';
      g += glyph(gl, kx + i * .95 * sp, tT + (38 - d) * .5 * sp, 'sym'); if (hasL) g += glyph(gl, kx + i * .95 * sp, tB + (38 - d) * .5 * sp + sp, 'sym'); }
    if (!si) score.meter.forEach((n, r) => { const s = String(n), tw = [...s].reduce((a, c) => a + GLYPHS['d' + c].w, 0) * sp / 250; let tx = kx + (nk * .95 + 1.2) * sp - tw / 2;
      for (const c of s) { g += glyph('d' + c, tx, tT + (1 + 2 * r) * sp, 'sym'); if (hasL) g += glyph('d' + c, tx, tB + (1 + 2 * r) * sp, 'sym'); tx += GLYPHS['d' + c].w * sp / 250; } });
    if (sys[0].b.num) g += `<text class="bn" x="${x0}" y="${f(tT - 1.1 * sp)}">${sys[0].b.num}</text>`;
    let x = x0 + hw; const X = new Map();
    sys.forEach(b => {
      const bx = x; let cx = x + 1.5 * sp * k * .8;
      b.cols.forEach(c => { cx += c.pre; X.set(Math.round(c.t * 1000), cx + .6 * sp); colPos.push({ t: c.t, x: cx + .6 * sp, sys: si }); cx += c.w * k + c.pre * (k - 1); });
      x = bx + b.w * k; barBox[b.b.i] = { x: bx, w: b.w * k, y: y0, h: sysH, sys: si };
      const last = b.b.i === score.bars.length - 1;
      back += `<rect class="bar" data-bar="${b.b.i}" x="${f(bx)}" y="${f(tT - 2 * sp)}" width="${f(b.w * k)}" height="${f(yBot - tT + 4 * sp)}"/>`;
      g += last ? `<path class="bl" d="M${f(x - .7 * sp)} ${f(tT)}V${f(yBot)}"/><path class="bl end" style="stroke-width:${f(.45 * sp)}" d="M${f(x - .2 * sp)} ${f(tT)}V${f(yBot)}"/>` : `<path class="bl" d="M${f(x)} ${f(tT)}V${f(yBot)}"/>`;
    });
    for (const H of hasL ? ['R', 'L'] : ['R']) for (const b of sys) g += drawBar(H, b, X, y0, xEnd);
    out += `<g class="sys" data-sys="${si}">${back}<rect class="cur" data-cur="${si}" rx="${f(.5 * sp)}" y="${f(tT - 1.6 * sp)}" height="${f(yBot - tT + 3.2 * sp)}" width="${f(2.5 * sp)}" x="-99"/>${g}</g>`;
    y0 += sysH;
  });

  function drawBar(H, b, X, y0, xEnd) {
    const list = score[H].filter(e => e.bar === b.b.i), staff = y0 + (H === 'R' ? above : bTop), mid = REF[H].mid;
    let s = '';
    const rx = .8 * sp, ry = .6 * sp;
    /* beams: quavers and shorter, inside one beat */
    const comp = score.meter[1] === 8, unit = comp ? 1.5 : 1, groups = []; let grp = [];
    const flush = () => { if (grp.length > 1) groups.push(grp); grp = []; };
    const off = b.b.len < score.full - EPS ? score.full - b.b.len : 0;
    list.forEach(e => {
      if (e.rest || e.d >= 1) { flush(); return; }
      if (grp.length) { const p = grp[grp.length - 1], q = v => Math.floor((v - b.b.t + off + EPS) / unit); if (q(p.t) !== q(e.t)) flush(); }
      grp.push(e);
    }); flush();
    const beamOf = new Map(); groups.forEach(g => g.forEach(e => beamOf.set(e, g)));
    const dir = es => { let a = 0, n = 0; es.forEach(e => e.notes.forEach(z => { a += z.dia - mid; n++; })); return a / n >= 0 ? -1 : 1; };   /* 1 means stem up */
    const E = new Map();
    list.filter(e => !e.rest).forEach(e => {
      const ys = e.notes.map(n => yOf(n, H, y0)), up = dir(beamOf.get(e) || [e]) === 1, x = X.get(Math.round(e.t * 1000));
      const lo = Math.max(...ys), hi = Math.min(...ys);
      E.set(e, { x, up, lo, hi, ys, sx: up ? x + rx * .96 : x - rx * .96, end: up ? hi - 3.3 * sp : lo + 3.3 * sp });
    });
    groups.forEach(g => {
      const a = E.get(g[0]), z = E.get(g[g.length - 1]), up = a.up, sg = up ? 1 : -1;
      let sl = (z.end - a.end) / (z.sx - a.sx); const mxs = 1.1 * sp / (z.sx - a.sx); sl = Math.max(-mxs, Math.min(mxs, sl));
      let c = a.end; g.forEach(e => { const q = E.get(e), want = (up ? q.hi - 2.9 * sp : q.lo + 2.9 * sp) - sl * (q.sx - a.sx); c = up ? Math.min(c, want) : Math.max(c, want); });
      const yy = x => c + sl * (x - a.sx), th = .5 * sp;
      g.forEach(e => { const q = E.get(e); q.end = yy(q.sx); q.beamed = true; });
      const beam = (x1, x2, lv) => { const o = sg * lv * .78 * sp; s += `<path class="bm" d="M${f(x1)} ${f(yy(x1) + o)}L${f(x2)} ${f(yy(x2) + o)}v${f(sg * th)}L${f(x1)} ${f(yy(x1) + o + sg * th)}z"/>`; };
      beam(a.sx - .06 * sp, z.sx + .06 * sp, 0);
      let run = null; g.forEach((e, i) => {
        const short = e.d < .5; if (short && run == null) run = i;
        if (run != null && (!short || i === g.length - 1)) { const j = short ? i : i - 1, p = E.get(g[run]), q = E.get(g[j]);
          if (j > run) beam(p.sx - .06 * sp, q.sx + .06 * sp, 1); else if (run > 0) beam(p.sx - 1.05 * sp, p.sx, 1); else beam(p.sx, p.sx + 1.05 * sp, 1); run = null; }
      });
    });
    list.forEach(e => {
      if (e.rest) {
        const whole = Math.abs(e.d - b.b.len) < EPS && b.b.len > 1.4, x = whole ? barBox[b.b.i].x + barBox[b.b.i].w / 2 : X.get(Math.round(e.t * 1000));
        const base = [4, 2, 1, .5, .25].find(v => v <= e.d + EPS), gl = whole || base === 4 ? 'r4' : { 2: 'r2', 1: 'r1', .5: 'r8', .25: 'r16' }[base];
        const w = GLYPHS[gl].w * sp / 250; s += glyph(gl, x - w / 2, staff + (gl === 'r4' ? 1 : 2) * sp, 'rest');
        if (!whole && Math.abs(e.d / base - 1.5) < .01) s += `<circle class="dot" cx="${f(x + w / 2 + .4 * sp)}" cy="${f(staff + 1.5 * sp)}" r="${f(.18 * sp)}"/>`;
        return;
      }
      const q = E.get(e), dotted = [6, 3, 1.5, .75, .375].some(v => Math.abs(v - e.d) < .01), base = dotted ? e.d / 1.5 : e.d, whole = base >= 4, open = base >= 2;
      let h = '';
      for (let d = (mid + 6); d <= e.notes[e.notes.length - 1].dia; d += 2) h += `<path class="ln" d="M${f(q.x - rx - .38 * sp)} ${f(staff + (REF[H].top - d) * .5 * sp)}h${f(2 * rx + .76 * sp)}"/>`;
      for (let d = (mid - 6); d >= e.notes[0].dia; d -= 2) h += `<path class="ln" d="M${f(q.x - rx - .38 * sp)} ${f(staff + (REF[H].top - d) * .5 * sp)}h${f(2 * rx + .76 * sp)}"/>`;
      if (!whole) h += `<path class="stem" d="M${f(q.sx)} ${f(q.up ? q.lo : q.hi)}V${f(q.end)}"/>`;
      if (!whole && base < 1 && !q.beamed) h += glyph((base < .5 ? 'f16' : 'f8') + (q.up ? 'u' : 'd'), q.sx - .06 * sp, q.end, 'sym');
      let accN = 0;
      e.notes.forEach((n, i) => {
        /* seconds sit side by side */
        const sec = i && n.dia - e.notes[i - 1].dia === 1 && !e.notes[i - 1].shift; n.shift = sec; const nx = q.x + (sec ? 1.75 * rx : 0), y = q.ys[i];
        if (n.showAcc) { h += glyph(n.alter === 1 ? 'sharp' : n.alter === -1 ? 'flat' : 'nat', q.x - rx - (1.25 + (accN % 2) * 1) * sp, y, 'sym'); accN++; }
        if (dotted) h += `<circle class="dot" cx="${f(q.x + (e.notes.some(z => z.shift) || sec ? 1.75 * rx : 0) + rx + .5 * sp)}" cy="${f(y - ((REF[H].top - n.dia) % 2 === 0 ? .5 * sp : 0))}" r="${f(.19 * sp)}"/>`;
        const lab = noteName(n, opt.names), wide = lab.length > 2 ? .62 : lab.length > 1 ? .78 : 1;
        h += `<g class="n${open ? ' open' : ''}" data-n="${e.id}-${i}"><ellipse class="hd" cx="${f(nx)}" cy="${f(y)}" rx="${f(whole ? rx * 1.12 : rx)}" ry="${f(ry)}" transform="rotate(${whole ? 0 : -14} ${f(nx)} ${f(y)})"/><text class="lt" x="${f(nx)}" y="${f(y)}" font-size="${f(1.1 * sp * wide)}" dy=".355em">${lab}</text><g class="mk"></g></g>`;
        n.px = nx; n.py = y;
        if (e.tieOut) {
          const nx2 = score[H][score[H].indexOf(e) + 1], xx = X.get(Math.round(nx2.t * 1000)), x2 = xx != null && nx2.bar <= b.b.i + 99 ? xx - rx : xEnd, bow = (q.up ? 1 : -1) * .9 * sp, yy = y + (q.up ? 1 : -1) * .75 * sp;
          h += `<path class="tie" d="M${f(nx + rx * .6)} ${f(yy)}Q${f((nx + x2) / 2)} ${f(yy + bow * 1.4)} ${f(x2)} ${f(yy)}Q${f((nx + x2) / 2)} ${f(yy + bow)} ${f(nx + rx * .6)} ${f(yy)}z"/>`;
        }
      });
      if (!e.tieIn) {
        const fs = e.notes.map(n => n.finger); const step = 1.25 * sp;
        if (H === 'R') { let y = Math.min(q.hi - ry, whole ? 1e9 : q.up ? q.end : 1e9, staff) - .55 * sp; fs.forEach((v, i) => { h += `<text class="fg" x="${f(q.x)}" y="${f(y - i * step)}" font-size="${f(1.25 * sp)}">${v}</text>`; }); }
        else { let y = Math.max(q.lo + ry, whole ? -1e9 : q.up ? -1e9 : q.end, staff + 4 * sp) + 1.4 * sp;[...fs].reverse().forEach((v, i) => { h += `<text class="fg" x="${f(q.x)}" y="${f(y + i * step)}" font-size="${f(1.25 * sp)}">${v}</text>`; }); }
      }
      s += `<g class="ev ${H}" data-ev="${e.id}">${h}</g>`;
    });
    return s;
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" class="score" width="${width}" height="${f(y0)}" viewBox="0 0 ${width} ${f(y0)}" role="img" aria-label="Sheet music for ${esc(score.song.title || 'exercise')}">${out}</svg>`;
  colPos.sort((a, b) => a.t - b.t);
  const at = t => { /* where the playhead is at time t */
    let i = 0; while (i + 1 < colPos.length && colPos[i + 1].t <= t + EPS) i++;
    const a = colPos[i], b = colPos[i + 1];
    if (b && b.sys === a.sys) return { sys: a.sys, x: a.x + (b.x - a.x) * Math.max(0, Math.min(1, (t - a.t) / (b.t - a.t))) };
    const bb = barBox.find(z => z.sys === a.sys && z.x + z.w > a.x), end = bb ? bb.x + bb.w : a.x, nt = b ? b.t : score.len;
    return { sys: a.sys, x: a.x + (end - a.x) * Math.max(0, Math.min(1, (t - a.t) / (nt - a.t || 1))) };
  };
  return { svg, sysH, at, barBox, height: y0, sp };
}
