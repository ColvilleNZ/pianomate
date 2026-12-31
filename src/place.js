/* The other way round: the app gives the name, you put the note on the stave. */
const PL = { on: false, streak: 0 };
const pick = a => a[Math.floor(Math.random() * a.length)], letterName = l => SET.names === 'doremi' ? SOLFEGE[l] : LETTERS[l];
const KIND = { w: ['semibreve', 'ronde'], h: ['minim', 'blanche'], q: ['crotchet', 'noire'], e: ['quaver', 'croche'], s: ['semiquaver', 'double croche'] };
/* each round is a list of things to place. exact: only that very line or space will do */
const some = (n, f) => { const o = []; while (o.length < n) { const v = f(o[o.length - 1]); if (!o.length || JSON.stringify(v) !== JSON.stringify(o[o.length - 1])) o.push(v); } return o; };
const PLACE = [
  { id: 'five', name: '1. First five notes', say: 'C, D, E, F or G. Any place on the stave with that name is fine.', make: () => some(4, () => ({ l: pick([0, 1, 2, 3, 4]) })) },
  { id: 'scale', name: '2. Climb the scale', say: 'Start on middle C and climb one step at a time, all the way to the next C.', make: () => [0, 1, 2, 3, 4, 5, 6, 7].map(i => ({ l: i % 7, dia: 28 + i })) },
  { id: 'treble', name: '3. Treble stave', say: 'Every letter now. Any place with that name is fine.', make: () => some(5, () => ({ l: pick([0, 1, 2, 3, 4, 5, 6]) })) },
  { id: 'bass', name: '4. Bass stave', say: 'The left hand\'s stave. The two dots of the clef sit either side of F.', bass: true, make: () => some(5, () => ({ l: pick([0, 1, 2, 3, 4, 5, 6]) })) },
  { id: 'keys', name: '5. From the keys', say: 'Look at the blue key, then put that exact note on the page.', both: true, keys: true, make: () => some(4, () => { const dia = 18 + Math.floor(Math.random() * 21); return { l: dia % 7, dia }; }) },
  { id: 'sharps', name: '6. Sharps and flats', say: 'Pick sharp or flat first, then place the note.', acc: true, make: () => some(4, () => { const a = pick([1, -1, 0, 1, -1]); return { l: pick(a === 1 ? [0, 1, 3, 4, 5] : a ? [1, 2, 4, 5, 6] : [0, 1, 2, 3, 4, 5, 6]), a }; }) },
  { id: 'length', name: '7. Name and length', say: 'Pick the right sort of note first, then place it.', kinds: true, make: () => some(4, () => ({ l: pick([0, 1, 2, 3, 4, 5, 6]), k: pick(['w', 'h', 'q', 'e', 's']) })) },
  { id: 'ear', name: '8. By ear', say: 'Listen, then write down what you heard. The first note is there to get you going.', ear: true, make: () => { let d = 28 + Math.floor(Math.random() * 4); const o = [{ l: d % 7, dia: d, given: true }]; for (let i = 0; i < 3; i++) { let n; do n = d + pick([-2, -1, -1, 1, 1, 2, 3]); while (n < 28 || n > 36); d = n; o.push({ l: d % 7, dia: d }); } return o; } },
];
const diaMidi = (d, a = 0) => 12 * (Math.floor(d / 7) + 1) + SEMI[d % 7] + a;
const plKb = new Keyboard($('#pKb'), m => { Sound.start(); Sound.note(m, 0, .8); plKb.flash(m, 'down', 300); }, () => {});
function placing(id) {
  stopPlay(); show('place'); Sound.start(); PL.on = true; const lv = PL.lv = PLACE.find(l => l.id === (id || SET.place)) || PLACE[0]; SET.place = lv.id; PL.streak = 0; PL.right = PL.tries = 0; save();
  $('#pLevel').innerHTML = PLACE.map(l => `<option value="${l.id}" ${l === lv ? 'selected' : ''}>${l.name}${(DB.place[l.id] || 0) >= 10 ? ', done' : ''}</option>`).join('');
  $('#pKbCase').hidden = !lv.keys; newRound(true);
}
function newRound(first) {
  clearTimeout(PL.next); const lv = PL.lv; PL.q = lv.make(); PL.i = 0; PL.miss = 0; PL.busy = false; PL.acc = 0; PL.kind = 'q'; PL.ghost = null; PL.put = PL.q.map(q => q.given ? { dia: q.dia, ok: true } : null); while (PL.q[PL.i].given) PL.i++;
  plTools(); plSay(first ? lv.say : askText()); plStat(); if (lv.keys) { plKb.el.className = 'kb names'; plKeys(); } plDraw(); if (lv.ear) setTimeout(() => PL.on && hearRound(), 350);
}
const want = q => letterName(q.l) + accText(q.a || 0) + (q.k ? `, ${KIND[q.k][0]} (${KIND[q.k][1]})` : '');
const askText = () => { const q = PL.q[PL.i], lv = PL.lv; return lv.keys ? 'Put the blue key on the page.' : lv.ear ? 'Where does the next note go?' : `Put ${want(q)} on the stave.`; };
const plSay = (t, c = '') => { $('#pSay').textContent = t; $('#pSay').className = c; };
function plStat() { $('#pStat').textContent = PL.tries ? `${PL.right} of ${PL.tries} right first time, ${PL.streak} in a row` : 'Touch the stave, slide up or down, let go'; }
function plKeys() { $('#pKb').style.setProperty('--kh', clamp(innerHeight * .17, 58, 130) + 'px'); plKb.range(43, 77, innerWidth > 700 ? 21 : 21); const q = PL.q[PL.i]; if (q && !PL.put[PL.i]?.ok) plKb.cls(diaMidi(q.dia), 'nR'); }
function plTools() {
  const lv = PL.lv, chips = lv.keys || lv.ear ? '' : `<div class="chips" aria-label="Notes to place">${PL.q.map((q, i) => `<span class="${i < PL.i ? 'did' : i === PL.i ? 'now' : ''}" ${i === PL.i ? 'aria-current="step"' : ''}>${letterName(q.l)}${accText(q.a || 0)}${q.k ? `<small>${KIND[q.k][0]}<br>${KIND[q.k][1]}</small>` : ''}</span>`).join('')}</div>`;
  $('#pAsk').innerHTML = chips + (lv.ear ? '<button class="ghost" data-hear>Hear it again</button>' : '');
  $('#pTools').innerHTML = (lv.acc ? `<div class="seg" role="group" aria-label="Sharp or flat">${[[-1, '\u266d flat'], [0, 'plain'], [1, '\u266f sharp']].map(([v, t]) => `<button data-acc="${v}" aria-pressed="${PL.acc === v}">${t}</button>`).join('')}</div>` : '') + (lv.kinds ? `<div class="seg kinds" role="group" aria-label="Sort of note">${Object.keys(KIND).map(k => `<button data-kind="${k}" aria-label="Note shape ${'whqes'.indexOf(k) + 1}" aria-pressed="${PL.kind === k}"><svg class="score" viewBox="0 0 40 50">${pen(9).note({ x: 17, dia: 32, top: 11, kind: k, up: true })}</svg></button>`).join('')}</div>` : '') + '<div class="nudge"><button class="ghost" data-mv="1" aria-label="Up one">\u25b2</button><button class="ghost" data-mv="-1" aria-label="Down one">\u25bc</button><button class="ghost" data-put>Put it here</button></div>';
}
function plDraw() {
  const el = $('#pStage'), lv = PL.lv, W = Math.min(el.clientWidth, 980), H = el.clientHeight; if (!W || !H) return; const n = PL.q.length, two = lv.both, rows = two ? 20 : 11.5, sp = clamp(Math.min(H / rows, W / (6 + n * 2.7)), 7, 26), A = pen(sp), h = rows * sp;
  const tT = lv.bass ? null : 3.6 * sp, tB = lv.bass ? 3.6 * sp : two ? 12.4 * sp : null, x0 = 5, x1 = W - 5, hx = 5.2 * sp, step = Math.min((W - hx - sp) / n, 6.5 * sp), X = i => hx + step * (i + .5);
  PL.g = { sp, tT, tB, h, W }; const at = d => { const b = tT == null || (two && d.side === 'L'); return b ? { top: tB, ref: 26 } : { top: tT, ref: 38 }; };
  let s = ''; if (PL.i < n) s += `<rect class="slot" x="${X(PL.i) - step * .46}" y="2" width="${step * .92}" height="${h - 4}" rx="${sp * .5}"/>`;
  if (tT != null) s += A.lines(x0, x1, tT) + A.g('gclef', x0 + .5 * sp, tT + 3 * sp); if (tB != null) s += A.lines(x0, x1, tB) + A.g('fclef', x0 + .5 * sp, tB + sp);
  const a = tT ?? tB, z = (tB ?? tT) + 4 * sp; s += `<path class="bl" d="M${x0} ${a}V${z}M${x1} ${a}V${z}"/>`;
  PL.put.forEach((p, i) => { if (p) s += A.note({ x: X(i), kind: PL.q[i].k || 'q', ...p, cls: p.ok ? PL.q[i].given ? '' : 'ok' : 'bad', acc: p.a || 0, ...at({ side: p.side ?? (p.dia < 28 ? 'L' : 'R') }) }); });
  if (PL.hint && PL.i < n) s += A.note({ x: X(PL.i), dia: PL.hint, kind: PL.q[PL.i].k || 'q', acc: PL.q[PL.i].a || 0, cls: 'tip', ...at({ side: PL.hint < 28 ? 'L' : 'R' }) });
  if (PL.ghost) { const q = PL.ghost; s += A.note({ x: X(PL.i), dia: q.dia, kind: lv.kinds ? PL.kind : 'q', acc: PL.acc, cls: 'ghost', ...at(q) }); }
  el.innerHTML = `<svg class="score" width="${W}" height="${h.toFixed(0)}" viewBox="0 0 ${W} ${h.toFixed(0)}" role="img" aria-label="Stave to put notes on">${s}</svg>`;
}
/* which line or space is that height? */
function plAt(y) {
  const { sp, tT, tB } = PL.g, two = tT != null && tB != null, low = tT == null || (two && y > (tT + 4 * sp + tB) / 2), top = low ? tB : tT, ref = low ? 26 : 38, d = Math.round(ref - (y - top) / (sp / 2));
  return { dia: clamp(d, low ? 14 : two ? 27 : 26, low ? (two ? 29 : 30) : 41), side: low ? 'L' : 'R' };
}
function place(p) {
  if (PL.busy || !PL.on) return; touchTime(); const lv = PL.lv, q = PL.q[PL.i], kindOk = !q.k || q.k === PL.kind, accOk = !lv.acc || (q.a || 0) === PL.acc, lineOk = q.dia != null ? p.dia === q.dia : p.dia % 7 === q.l, ok = kindOk && accOk && lineOk;
  Sound.start(); Sound.note(diaMidi(p.dia, PL.acc), 0, .8, .7); const n = spell(diaMidi(p.dia));
  if (ok) {
    PL.put[PL.i] = { dia: p.dia, side: p.side, a: PL.acc, ok: true }; PL.tries++; if (!PL.miss) { PL.right++; PL.streak++; } else PL.streak = 0; learn({ dia: p.dia }, !PL.miss); DB.days[dayKey()] = DB.days[dayKey()] || 1; const before = DB.place[lv.id] || 0; DB.place[lv.id] = Math.max(before, PL.streak); save();
    PL.i++; PL.miss = 0; PL.hint = null; PL.acc = 0; const done = PL.i >= PL.q.length, nx = PLACE[PLACE.indexOf(lv) + 1]; plStat(); plTools(); plDraw(); if (lv.keys) plKeys();
    if (PL.streak >= 10 && before < 10) { plSay(nx ? `Ka pai, ten in a row. Have a go at level ${nx.name}.` : 'Ka pai, ten in a row on the hardest one.', 'ok'); placeDone(); }
    else plSay(done ? 'Got them all. Listen.' : `Yes. ${askText()}`, 'ok');
    if (done) { PL.busy = true; const t = 700; PL.next = setTimeout(() => { hearRound(); PL.next = setTimeout(() => PL.on && newRound(), PL.q.length * 330 + 900); }, t); }
    return;
  }
  PL.miss++; const off = q.dia != null ? q.dia - p.dia : (() => { let d = ((q.l - p.dia % 7) % 7 + 7) % 7; if (d > 3) d -= 7; const [lo, hi] = lv.bass ? [14, 30] : [26, 41]; return p.dia + d > hi ? d - 7 : p.dia + d < lo ? d + 7 : d; })(); PL.put[PL.i] = null; PL.bad = p;
  let t = lineOk ? '' : lv.ear ? `Not quite. It should be ${off > 0 ? 'higher' : 'lower'}.` : `That is ${nm(n, !!lv.keys)}. ${lv.keys ? 'You want' : want({ l: q.l }) + ' is'} ${Math.abs(off)} ${Math.abs(off) === 1 ? 'step' : 'steps'} ${off > 0 ? 'up' : 'down'}.`;
  if (lineOk && !kindOk) t = `Right place, wrong sort of note. ${KIND[q.k][0][0].toUpperCase() + KIND[q.k][0].slice(1)} is ${{ w: 'hollow with no stem', h: 'hollow with a stem', q: 'filled in with a plain stem', e: 'filled in with one tail', s: 'filled in with two tails' }[q.k]}.`; else if (lineOk && !accOk) t = `Right place. Now it needs ${q.a === 1 ? 'a sharp' : q.a === -1 ? 'a flat' : 'to be plain'}.`;
  if (PL.miss >= 2 && !lineOk) { PL.hint = q.dia ?? p.dia + off; t += ' The yellow one shows where.'; } plSay(t, 'bad'); PL.put[PL.i] = { dia: p.dia, side: p.side, a: PL.acc, ok: false }; const i = PL.i; plDraw(); setTimeout(() => { if (PL.on && PL.i === i && PL.put[i] && !PL.put[i].ok) { PL.put[i] = null; plDraw(); } }, 900);
}
function placeDone() { const o = $('#pLevel').selectedOptions[0]; if (o && !/done/.test(o.textContent)) o.textContent += ', done'; }
function hearRound() { PL.q.forEach((q, i) => { const p = PL.put[i], d = q.dia ?? (p && p.dia); if (d != null) Sound.note(diaMidi(d, q.a || 0), i * (PL.lv.ear ? .5 : .33), PL.lv.ear ? .5 : .4, .6); }); }
function wirePlace() {
  const el = $('#pStage'); let down = null, y0 = 0; /* where the lines are close together, a finger moves the note at a slower rate, so it is easy to get right */
  const at = e => { const r = el.querySelector('svg').getBoundingClientRect(), k = e.pointerType === 'touch' ? clamp(PL.g.sp / 15, .4, 1) : 1; return plAt((down != null ? y0 + (e.clientY - y0) * k : e.clientY) - r.top); };
  const move = e => { if (PL.busy || PL.i >= PL.q.length) return; const p = at(e); if (PL.ghost && PL.ghost.dia === p.dia && PL.ghost.side === p.side) return; PL.ghost = p; plDraw(); };
  el.addEventListener('pointerdown', e => { if (e.button) return; e.preventDefault(); down = e.pointerId; y0 = e.clientY; try { el.setPointerCapture(down); } catch (x) {} move(e); });
  el.addEventListener('pointermove', e => { if (down === e.pointerId || e.pointerType === 'mouse') move(e); });
  el.addEventListener('pointerup', e => { if (down !== e.pointerId) return; const p = at(e); down = null; PL.ghost = null; place(p); });
  for (const t of ['pointercancel', 'pointerleave']) el.addEventListener(t, () => { if (t === 'pointercancel') down = null; if (down == null && PL.ghost) { PL.ghost = null; plDraw(); } });
  const nudge = d => { if (PL.busy || PL.i >= PL.q.length) return; const lv = PL.lv, g = PL.ghost || { dia: lv.bass ? 22 : lv.both ? 28 : 34, side: lv.bass ? 'L' : 'R' }, n = PL.ghost ? clamp(g.dia + d, lv.bass || lv.both ? 14 : 26, lv.bass ? 30 : 41) : g.dia; PL.ghost = { dia: n, side: lv.both ? (n < 28 ? 'L' : 'R') : g.side }; plDraw(); }, put = () => { if (!PL.ghost) return; const p = PL.ghost; PL.ghost = null; place(p); };
  $('#place').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const d = b.dataset; if (d.mv) nudge(+d.mv); else if ('put' in d) put(); else if ('hear' in d) hearRound(); else if (d.acc != null) { PL.acc = +d.acc; plTools(); } else if (d.kind) { PL.kind = d.kind; plTools(); } });
  PL.key = e => { if (e.key === 'ArrowUp') nudge(1); else if (e.key === 'ArrowDown') nudge(-1); else if (e.key === 'Enter' && !/BUTTON|SELECT/.test(e.target.tagName)) put(); else return; e.preventDefault(); };
  $('#pLevel').onchange = e => placing(e.target.value); $('#pBack').onclick = home;
}
wirePlace(); home();
/* the message above can change height, so keep the drawing and the touch in step */
if (window.ResizeObserver) new ResizeObserver(() => { if (PL.on && PL.lv && PL.q) plDraw(); }).observe($('#pStage'));
