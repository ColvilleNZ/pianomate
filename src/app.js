/* Piano Mate: screens, practice modes, feedback and progress. */
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const STORE = 'pianomate';
const DEF = { songs: {}, days: {}, know: {}, own: [], signs: {}, place: {}, set: { place: 'five', letters: 'fade', names: 'abc', fingers: true, hand: true, keys: 'stuck', keyNames: true, view: 'sheet', metro: true, backing: true, phones: false, midiSound: false, size: 14, cents: 0, delay: 0, bpm: 90, beats: 4, sub: 1, click: 'wood', clickVol: .7, accent: true, flash: true, count: 1, faster: '', piano: 'big', slim: false, mode: 'wait', read: 'five' } };
let DB = structuredClone(DEF);
try { const d = JSON.parse(localStorage.getItem(STORE)); if (d) { DB = { ...DB, ...d, set: { ...DB.set, ...d.set } }; } } catch (e) { /* private window: carry on without saving */ }
const save = () => { try { localStorage.setItem(STORE, JSON.stringify(DB)); return true; } catch (e) { return false; } };
const SET = DB.set;
const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const seg = (el, items, val, fn) => { el.innerHTML = items.map(([v, t]) => `<button type="button" data-v="${v}" aria-pressed="${v === val}">${t}</button>`).join(''); el.onclick = e => { const b = e.target.closest('button'); if (!b) return; [...el.children].forEach(c => c.setAttribute('aria-pressed', c === b)); fn(b.dataset.v); }; };
const STAR = c => `<svg viewBox="0 0 24 24" class="${c ? 'y' : ''}"><path d="M12 2l3 6.600 7 .8-5.200 4.900 1.400 7.100L12 17.900 5.800 21.400l1.400-7.100L2 9.400l7-.8z"/></svg>`;
const stars = n => `<span class="stars" role="img" aria-label="${n} of 3 stars">${[1, 2, 3].map(i => STAR(i <= n)).join('')}</span>`;
const nm = (n, o = true) => noteName(n, SET.names, o);
const nmMidi = m => nm(spell(m, P.score ? P.score.fifths : 0));

/* ---------- on screen piano ---------- */
class Keyboard {
  constructor(el, onDown, onUp) {
    this.el = el; this.keys = {}; const held = new Map();
    const hit = e => { const k = document.elementFromPoint(e.clientX, e.clientY); return k && k.closest && el.contains(k) ? k.closest('.k') : null; };
    el.addEventListener('pointerdown', e => { const k = hit(e); if (!k) return; e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch (x) {} held.set(e.pointerId, +k.dataset.m); onDown(+k.dataset.m); });
    el.addEventListener('pointermove', e => { if (!held.has(e.pointerId)) return; const k = hit(e), m = k ? +k.dataset.m : null; if (m !== held.get(e.pointerId) && m) { onUp(held.get(e.pointerId)); held.set(e.pointerId, m); onDown(m); } });
    for (const t of ['pointerup', 'pointercancel']) el.addEventListener(t, e => { if (held.has(e.pointerId)) { onUp(held.get(e.pointerId)); held.delete(e.pointerId); } });
  }
  range(lo, hi, minWhite = 14) {
    let a = Math.floor(keyPos(lo)), b = Math.ceil(keyPos(hi)); a -= ((a % 7) + 7) % 7 >= 3 ? ((a % 7) - 3) : a % 7;
    while (b - a + 1 < minWhite) { b++; if (b - a + 1 < minWhite && a > 14) a--; }
    this.a = a; this.b = b; const n = b - a + 1; this.n = n; this.keys = {}; let h = '';
    for (let i = a; i <= b; i++) {
      const m = whiteMidi(i); h += this.html(m, 'w', (i - a) / n * 100, 100 / n);
      if (i < b && isBlack(m + 1)) h += this.html(m + 1, 'b', (i - a + .69) / n * 100, 62 / n);
    }
    this.el.innerHTML = `<div class="keys">${h}</div><svg class="hand"></svg>`;
    this.el.querySelectorAll('.k').forEach(k => { this.keys[k.dataset.m] = k; }); return this;
  }
  html(m, c, l, w) { const s = spell(m); return `<div class="k ${c}" data-m="${m}" style="left:${l}%;width:${w}%"><u></u><span>${noteName(s, SET.names, s.letter === 0 && SET.names === 'abc')}</span></div>`; }
  x(m) { return (keyPos(m) - this.a + .5) / this.n; }                  /* centre of a key, 0 to 1 */
  cls(m, c, on = true) { const k = this.keys[m]; if (k) k.classList.toggle(c, on); }
  flash(m, c, ms = 380) { const k = this.keys[m]; if (!k) return; k.classList.add(c); clearTimeout(k['_' + c]); k['_' + c] = setTimeout(() => k.classList.remove(c), ms); }
  next(notes) { for (const m in this.keys) this.keys[m].classList.remove('nR', 'nL'); notes.forEach(n => { const k = this.keys[n.midi]; if (k) { k.classList.add('n' + n.hand); k.firstChild.textContent = n.finger; } }); }
  /* the hands: fingertips sit on the keys, the ones to use are coloured in */
  hands(list, e = 62) {
    const svg = this.el.querySelector('.hand'); if (!svg) return; const W = this.el.clientWidth, H = this.el.querySelector('.keys').clientHeight; if (!list || !W) { svg.innerHTML = ''; return; }
    const kw = W / this.n; let s = '';
    list.forEach(({ hand, notes, soft }) => {
      if (!notes.length) return; const d = hand === 'R' ? 1 : -1, known = {}; notes.forEach(n => { known[n.finger] = keyPos(n.midi) - this.a + .5; });
      const fs = Object.keys(known).map(Number).sort(), tip = [0];
      for (let f = 1; f <= 5; f++) {
        const lo = fs.filter(z => z < f).pop(), hi = fs.find(z => z > f), n = notes.find(z => z.finger === f), x = known[f] != null ? known[f] : lo && hi ? known[lo] + (known[hi] - known[lo]) * (f - lo) / (hi - lo) : lo ? known[lo] + d * (f - lo) * .95 : known[hi] - d * (hi - f) * .95;
        tip.push([x * kw, n && isBlack(n.midi) ? H * .5 : Math.min(H * .97, H * [0, .93, .8, .75, .8, .89][f] + Math.min(kw, e * .62) * .39)]);
      }
      s += handArt({ d, tip, gap: Math.min(kw, e * .62), y0: H, e, on: new Set(soft ? [] : fs), col: `var(--${hand})`, faint: soft });
    });
    svg.setAttribute('viewBox', `0 0 ${W} ${H + e}`); svg.innerHTML = s;
  }
}

/* ---------- progress ---------- */
const byId = id => [...SONGS, ...LESSONS].find(s => s.id === id) || TOPICS.find(t => t.id === id) || DB.own.find(s => s.id === id);
const starsOf = id => (DB.songs[id] || {}).stars || 0;
function streak() { let n = 0; const d = new Date(); if (!DB.days[dayKey(d)]) d.setDate(d.getDate() - 1); while (DB.days[dayKey(d)]) { n++; d.setDate(d.getDate() - 1); } return n; }
const know = n => DB.know[n.dia] || 0;
function learn(n, good) { DB.know[n.dia] = clamp(know(n) + (good ? 1 : -2), 0, 6); }
const KNOWN = 4;
let active = 0, lastAct = 0;
function touchTime() { const n = performance.now(); if (lastAct && n - lastAct < 15000) { active += n - lastAct; if (active > 5000) { DB.days[dayKey()] = (DB.days[dayKey()] || 0) + active / 1000; active = 0; save(); } } lastAct = n; }

/* ---------- home ---------- */
let lev = 'all';
/* one screen at a time */
function show(id) { if (id !== 'signs') stopSign(); if (id !== 'read') R.on = false; if (typeof PL !== 'undefined') { PL.on = false; clearTimeout(PL.next); } for (const s of ['home', 'play', 'read', 'signs', 'place']) $('#' + s).hidden = s !== id; if (id !== 'play') P.score = null; }
function home() {
  stopPlay(); show('home');
  const next = PATH.find(id => !starsOf(id)) || PATH[0], nx = byId(next);
  $('#next').textContent = (Object.keys(DB.songs).length ? 'Carry on: ' : 'Start here: ') + nx.title; $('#next').onclick = () => open(next);
  const mins = Math.round(Object.values(DB.days).reduce((a, b) => a + b, 0) / 60), kn = Object.values(DB.know).filter(v => v >= KNOWN).length, st = streak();
  $('#stats').innerHTML = [[st, st === 1 ? 'day in a row' : 'days in a row'], [mins, mins === 1 ? 'minute played' : 'minutes played'], [kn, kn === 1 ? 'note you can read' : 'notes you can read']].map(([v, l]) => `<div><dt>${l}</dt><dd>${v}</dd></div>`).join('');
  $('#path').innerHTML = PATH.map((id, i) => { const s = byId(id), d = starsOf(id); return `<li class="${s.lesson ? '' : 'song'} ${d ? 'done' : ''} ${id === next ? 'now' : ''}"><button data-id="${id}"><i>${i + 1}</i><span>${esc(s.title)}</span><small>${s.lesson ? 'Lesson' : 'Song'}${d ? ', done' : ''}</small></button></li>`; }).join('');
  const now = $('#path .now'); if (now) $('#path').scrollLeft = now.offsetLeft - $('#path').offsetLeft - 160;
  const row = (act, t, sub, st) => `<li><button class="s" ${act}><b>${t}</b>${st}<small>${sub}</small></button></li>`, done = PLACE.filter(l => (DB.place[l.id] || 0) >= 10).length;
  $('#learnL').innerHTML = row('data-learn="read"', 'Name the note', 'See a note, say what it is', '') + row('data-learn="place"', 'Put the note on the stave', done ? `${done} of ${PLACE.length} levels done` : `Get the letters, place the notes, ${PLACE.length} levels`, '') + TOPICS.map(t => { const k = t.signs.filter(sKnown).length; return row(`data-id="${t.id}"`, esc(t.title), k ? `${k} of ${t.signs.length} learned` : `${t.signs.length} signs`, stars(starsOf(t.id))); }).join('') + row('data-learn="mixed"', 'Quiz on all the signs', 'A dozen, mostly ones you don\'t know yet', '');
  list();
}
function list() {
  const q = $('#find').value.trim().toLowerCase(), L = ['', 'Easy', 'Getting there', 'Medium', 'Challenge'];
  const all = [...DB.own, ...SONGS].filter(s => (lev === 'all' || (lev === 'own' ? s.own : String(s.level) === lev)) && (s.title + ' ' + s.by).toLowerCase().includes(q));
  $('#songs').innerHTML = all.map(s => `<li><button class="s" data-id="${esc(s.id)}"><b>${esc(s.title)}</b>${stars(starsOf(s.id))}<small>${esc(s.by)}, ${s.own ? 'your song' : L[s.level].toLowerCase()}</small></button>${s.own ? `<button class="rm" data-rm="${esc(s.id)}" aria-label="Remove ${esc(s.title)}"><svg width="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.500"><path d="M6 6l12 12M18 6L6 18"/></svg></button>` : ''}</li>`).join('') || `<li><p style="padding:14px 6px">${lev === 'own' && !q ? 'Nothing here yet. Turn a song into sheet music below to add one.' : 'No song by that name. You can add your own below.'}</p></li>`;
}

/* ---------- player ---------- */
/* fold the controls away. Small screens start folded, big ones remember what you chose */
function fold(v) {
  const s = P.small = innerWidth <= 740 || innerHeight <= 560; if (v != null) { P.slim = v; if (!s) { SET.slim = v; save(); } }
  const pl = $('#play'), flat = innerHeight <= 480; pl.classList.toggle('small', s); pl.classList.toggle('slim', !!P.slim); pl.classList.toggle('flat', flat); pl.classList.toggle('noBeat', !SET.flash);
  if (flat && P.slim) $('#bar').insertBefore($('#sayRow'), $('#micBtn')); else pl.insertBefore($('#sayRow'), $('#stage'));
  const b = $('#menuBtn'); b.textContent = P.slim ? 'Menu' : s ? 'Close' : 'Hide menu'; b.setAttribute('aria-expanded', !P.slim); if (P.score && !pl.hidden && v != null) layout();
}
const P = { score: null, running: false, mode: 'wait', hands: 'B', speed: 1, a: 0, b: 0 };
const kb = new Keyboard($('#kb'), m => press(m, 'touch'), release), heroKb = new Keyboard($('#heroKb'), m => { Sound.start(); Sound.note(m, 0, 2); heroKb.flash(m, 'down', 300); }, () => {});
const say = (t, c = '') => { const e = $('#say'); if (e.textContent !== t) e.textContent = t; e.className = c; };
const MODE_SAY = { listen: 'Press Start and the app plays it for you. Watch the keys and follow the music.', wait: 'Press Start. The app waits for you at every note, so take your time.', time: 'Press Start. You get a count in, then play along in time. You will see how you went at the end.' };

function open(id) {
  const song = byId(id); if (!song) return; if (song.topic) { signs(id); return; } stopPlay(); Sound.start();
  try { P.score = buildScore(song.own ? ownSong(song) : song); } catch (e) { alertBox('That song could not be opened', e.message); return; }
  const sc = P.score, hasL = sc.L.some(e => !e.rest), hasR = sc.R.some(e => !e.rest);
  if (song.src) { song.bpm = sc.song.bpm; song.meter = sc.song.meter; }
  P.song = song; P.pick = null; P.speed = (DB.songs[id] || {}).speed || (song.lesson ? 1 : .7); P.mode = SET.mode; P.a = 0; P.b = sc.bars.length - 1; P.two = hasL && hasR; P.hands = P.two ? (song.lesson ? 'B' : (DB.songs[id] || {}).hands || 'R') : hasL ? 'L' : 'R';
  { const keepScore = P.score; show('play'); P.score = keepScore; } $('#pTitle').textContent = song.title; $('#pBy').textContent = song.by;
  seg($('#mode'), [['listen', 'Listen'], ['wait', 'Step by step'], ['time', 'In time']], P.mode, v => { stopPlay(); P.mode = SET.mode = v; save(); clearMarks(); reset(); say(MODE_SAY[v]); });
  $('#hands').hidden = !P.two; seg($('#hands'), [['R', 'Right hand'], ['L', 'Left hand'], ['B', 'Both']], P.hands, v => { stopPlay(); P.hands = v; keep({ hands: v }); draw(); });
  seg($('#help'), [['lots', 'Lots of help'], ['some', 'Some'], ['none', 'None']], helpLevel(), v => {
    Object.assign(SET, { lots: { letters: 'all', keys: 'on', fingers: true, hand: true, keyNames: true }, some: { letters: 'fade', keys: 'stuck', fingers: true, hand: true, keyNames: true }, none: { letters: 'off', keys: 'off', fingers: false, hand: false, keyNames: false } }[v]); save(); options(); layout(); });
  fold(); P.slim = P.small ? !song.fresh : SET.slim; fold(); $('#speed').value = Math.round(P.speed * 100); $('#from').value = 1; $('#to').value = $('#to').max = $('#from').max = P.b + 1; showSpeed(); options(); layout();
  if (P.song.fresh) layout(); $('#tweak').hidden = !song.src; $('#adj').hidden = !song.src || !song.fresh; $('#tweak').setAttribute('aria-expanded', !$('#adj').hidden); if (song.src) adjust();
  if (song.lesson) lessonBox(song); say(song.src && song.fresh ? 'Here it is. Press Listen then Start to hear it, and adjust anything below the buttons.' : MODE_SAY[P.mode]); delete song.fresh;
}
const keep = o => { DB.songs[P.song.id] = { ...DB.songs[P.song.id], ...o }; save(); };
const helpLevel = () => SET.letters === 'all' && SET.keys === 'on' ? 'lots' : SET.letters === 'fade' && SET.keys === 'stuck' ? 'some' : SET.letters === 'off' && SET.keys === 'off' ? 'none' : '';
const showSpeed = () => { $('#speedOut').textContent = `${Math.round(P.speed * 100)}%, ${Math.round(P.song.bpm * P.speed / clickUnit(P.song.meter))} bpm`; };
const clickUnit = m => m[1] === 8 ? (m[0] % 3 === 0 && m[0] > 3 ? 1.5 : .5) : m[1] === 2 ? 2 : 1;

function options() {
  const c = (k, t) => `<label><input type="checkbox" id="o-${k}" data-k="${k}" ${SET[k] ? 'checked' : ''}>${t}</label>`, s = (k, t, o) => `<label>${t}<select id="o-${k}" data-k="${k}">${o.map(([v, l]) => `<option value="${v}" ${String(SET[k]) === String(v) ? 'selected' : ''}>${l}</option>`).join('')}</select></label>`;
  $('#opts').innerHTML = s('letters', 'Letters in the notes', [['all', 'On every note'], ['fade', 'Fade as I learn them'], ['off', 'Off']]) + s('names', 'Note names', [['abc', 'A B C'], ['doremi', 'Do Ré Mi']]) + s('keys', 'Light up the next key', [['on', 'Always'], ['stuck', 'When I get stuck'], ['off', 'Never']]) + s('view', 'Show', [['sheet', 'Sheet music'], ['fall', 'Falling notes'], ['lined', 'Falling, with the written note'], ['both', 'Both, one above the other']]) + s('size', 'Music size', [[10, 'Small'], [14, 'Medium'], [18, 'Large'], [22, 'Extra large']]) + s('piano', 'Piano on the screen', [['big', 'Normal'], ['small', 'Small'], ['off', 'Hidden']]) + s('hand', 'Picture of the hands', [['true', 'On the keys'], ['side', 'Beside the music'], ['false', 'Off']]) + c('fingers', 'Finger numbers') + c('keyNames', 'Names on the keys') + c('metro', 'Metronome') + c('backing', 'App plays the other hand') + c('phones', "I'm wearing headphones");
  [...$('#help').children].forEach(b => b.setAttribute('aria-pressed', b.dataset.v === helpLevel()));
}
function layout() {
  const v = SET.view; $('#stage').className = v; $('#sheet').hidden = v === 'fall' || v === 'lined'; $('#fall').hidden = v === 'sheet';
  const sc = P.score, ms = sc.steps.flatMap(s => s.notes.map(n => n.midi)), W = innerWidth, H = innerHeight;
  const lo = SET.piano === 'small', off = SET.piano === 'off', side = SET.hand && (SET.hand === 'side' || off || H <= 520) && W > 330, keys = SET.hand && !side;
  $('#kbCase').hidden = off; $('#kb').style.setProperty('--kh', clamp(H * (lo ? .12 : .19), lo ? 54 : 70, lo ? 110 : 170) + 'px'); $('#kb').className = 'kb' + (SET.keyNames ? ' names' : '') + (SET.fingers ? ' fgk' : '') + (keys ? ' withHand' : '');
  kb.range(Math.min(...ms), Math.max(...ms), W > 900 ? 22 : W > 560 ? 15 : 10); P.he = clamp(W / kb.n * 1.9, 56, Math.min(108, H * .12)); $('#kb').style.setProperty('--he', P.he + 'px');
  $('#chart').hidden = !side; draw();
}
function draw() {
  const sc = P.score; if (!sc) return; const w = Math.max(200, Math.min(1500, $('#sheet').clientWidth - 24 || $('#stage').clientWidth - 24)); let sp = clamp(+SET.size * (w < 560 ? .82 : 1), 7.5, 22);
  P.eng = engrave(sc, w, sp, { names: SET.names });
  /* on a small screen, shrink a little so a whole line can always be seen */
  const room = $('#sheet').clientHeight - 8; if (room > 120 && P.eng.sysH > room && sp > 6.4) { sp = Math.max(6.4, sp * room / P.eng.sysH); P.eng = engrave(sc, w, sp, { names: SET.names }); }
  $('#sheet').innerHTML = P.eng.svg; P.svg = $('#sheet svg');
  P.svg.classList.toggle('fgOn', SET.fingers); P.el = {}; P.svg.querySelectorAll('.n').forEach(g => { P.el[g.dataset.n] = g; }); P.all = new Map(); sc.steps.forEach(s => s.notes.forEach(n => P.all.set(`${n.ev.id}-${n.ev.notes.indexOf(n)}`, n)));
  if (P.two && P.hands !== 'B') P.svg.querySelectorAll('.ev.' + (P.hands === 'R' ? 'L' : 'R')).forEach(e => e.classList.add('dim'));
  sc.steps.forEach(s => s.notes.forEach(n => { if (n.res) paint(n); })); labels(); shade(); if (!P.running) reset(); else if (P.mode === 'wait') target(true);
}
const elOf = n => P.el[`${n.ev.id}-${n.ev.notes.indexOf(n)}`];
function labels() { P.svg.querySelectorAll('.n').forEach(g => { const n = nodeNote(g); g.classList.toggle('lab', SET.letters === 'all' || (SET.letters === 'fade' && know(n) < KNOWN)); }); }
const nodeNote = g => { const [e, i] = g.dataset.n.split('-').map(Number); P.evById = P.evById && P.evById.sc === P.score ? P.evById : Object.assign([...P.score.R, ...P.score.L].reduce((o, v) => (o[v.id] = v, o), {}), { sc: P.score }); return P.evById[e].notes[i]; };
function shade() { P.svg.querySelectorAll('.bar').forEach(r => { const i = +r.dataset.bar; r.style.fill = i < P.a || i > P.b ? '#1c171418' : ''; }); }
function clearMarks() { if (!P.score) return; P.score.steps.forEach(s => s.notes.forEach(n => { n.res = null; paint(n); })); }
function paint(n) {
  const g = elOf(n); if (!g) return; const r = n.res; g.classList.remove('ok', 'near', 'bad'); const mk = g.querySelector('.mk'); mk.innerHTML = ''; if (!r) return;
  g.classList.add(r.s === 'ok' ? 'ok' : r.s === 'early' || r.s === 'late' || r.s === 'fixed' ? 'near' : 'bad');
  const sg = { early: '\u2039', late: '\u203a', miss: '\u00d7', wrong: '\u00d7' }[r.s]; if (sg) { const sp = P.eng.sp, side = r.s === 'early' ? -1 : 1; mk.innerHTML = r.s === 'miss' || r.s === 'wrong' ? `<text x="${n.px}" y="${n.py - sp * .7}" font-size="${sp * 1.5}">${sg}</text>` : `<text x="${n.px + side * sp * 1.25}" y="${n.py + sp * .5}" font-size="${sp * 1.8}">${sg}</text>`; }
}
function explain(n) {
  const r = n.res, name = nm(n), where = `${name}, ${n.hand === 'R' ? 'right' : 'left'} hand, finger ${n.finger}`; if (!r) return where + '.';
  const ms = Math.abs(Math.round(r.d || 0)); return where + ': ' + { ok: r.d != null ? `spot on, ${ms} ms off the beat.` : 'got it first time.', early: `right note, ${ms} ms early.`, late: `right note, ${ms} ms late.`, fixed: 'got there after another try.', miss: 'not heard.', wrong: `${r.p != null ? nmMidi(r.p) + ' was played instead.' : 'missed.'}` }[r.s];
}

const pickSteps = () => P.score.steps.filter(s => s.bar >= P.a && s.bar <= P.b).map(s => ({ s, t: s.t, bar: s.bar, notes: s.notes.filter(n => P.hands === 'B' || n.hand === P.hands) })).filter(x => x.notes.length);
function cursor(t, follow = true) {
  if (!P.eng) return; const p = P.eng.at(t), w = 2.5 * P.eng.sp;
  P.svg.querySelectorAll('.cur').forEach(c => c.setAttribute('x', +c.dataset.cur === p.sys ? p.x - w / 2 : -999));
  if (follow && P.sysShown !== p.sys) { P.sysShown = p.sys; const sh = $('#sheet'), y = p.sys * P.eng.sysH, room = sh.clientHeight; if (P.eng.height > room) sh.scrollTo({ top: Math.max(0, y - Math.max(0, (room - P.eng.sysH) * .15)), behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); }
}
function reset() {
  P.act = pickSteps(); P.idx = 0; P.sysShown = -1; $('#run').textContent = 'Start'; const f = P.act[0]; P.t = P.score.bars[P.a].t; if (f) { cursor(f.t); guide(f, SET.keys === 'on'); } else kb.next([]); drawFall();
}
/* light the keys and place the hands */
function guide(st, lit) {
  kb.next(lit && st ? st.notes : []);
  const i = P.act.indexOf(st), hs = P.hands === 'B' ? ['L', 'R'] : [P.hands];
  const list = hs.map(h => { const now = st.notes.filter(n => n.hand === h); if (now.length) return { hand: h, notes: now, soft: !lit && SET.keys !== 'on' };
    const nx = P.act.slice(i).find(s => s.notes.some(n => n.hand === h)) || [...P.act.slice(0, i)].reverse().find(s => s.notes.some(n => n.hand === h)); return { hand: h, notes: nx ? nx.notes.filter(n => n.hand === h) : [], soft: true }; });
  kb.hands($('#kb').classList.contains('withHand') ? list : null, P.he); if (!$('#chart').hidden) $('#chart').innerHTML = list.map(z => handChart(z.hand, new Set(z.soft ? [] : z.notes.map(n => n.finger).sort()))).join('');
}

function start() {
  Sound.start(); if (P.running) { stopPlay(); say(P.mode === 'time' ? 'Stopped. Press Start to go again from the first bar.' : 'Stopped.'); reset(); return; }
  P.act = pickSteps(); if (!P.act.length) { say('There is nothing for that hand in those bars.', 'bad'); return; }
  clearMarks(); P.running = true; $('#play').classList.add('going'); P.sysShown = -1; $('#run').textContent = 'Stop'; if (P.mode !== 'wait') Metro.stop(); if (P.small && !P.slim) fold(true); P.idx = 0; P.extra = []; P.took = { hands: P.hands, whole: P.a === 0 && P.b === P.score.bars.length - 1 };
  if (navigator.wakeLock) navigator.wakeLock.request('screen').then(w => { P.wake = w; if (!P.running) w.release(); }).catch(() => {});
  if (P.mode === 'wait') { target(); loopFrame(); return; }
  const sc = P.score, spb = 60 / (P.song.bpm * P.speed), b0 = sc.bars[P.a], pu = P.a === 0 && sc.pickup, grid = pu ? b0.t + b0.len : b0.t;
  P.spb = spb; P.grid = grid; P.sub = SET.sub; P.unit = clickUnit(sc.meter) / P.sub; P.end = sc.bars[P.b].t + sc.bars[P.b].len;
  const from = P.mode === 'listen' ? b0.t - .5 / spb : grid - sc.full * (SET.count + (pu ? 1 : 0)); P.beat = Math.ceil((from - grid) / P.unit - EPS); P.from = b0.t;
  P.t0 = performance.now() + 250 - from * spb * 1000; P.played = 0; P.back = 0;
  P.backing = P.mode === 'listen' ? P.act : P.two && P.hands !== 'B' && SET.backing && (!Mic.on || SET.phones) ? sc.steps.filter(s => s.bar >= P.a && s.bar <= P.b).map(s => ({ t: s.t, notes: s.notes.filter(n => n.hand !== P.hands) })).filter(s => s.notes.length) : [];
  P.flat = P.mode === 'time' ? P.act.flatMap(s => s.notes.map(n => ({ n, t: s.t, at: P.t0 + s.t * spb * 1000 }))) : []; P.lit = -1;
  say(P.mode === 'time' ? 'Listen to the count.' : 'Playing. Follow the yellow marker.'); loopFrame();
}
function stopPlay() { P.running = false; $('#play').classList.remove('going'); cancelAnimationFrame(P.raf); Sound.hush(); if (!Metro.on) beatLights(-1, 0); if (P.wake) { P.wake.release().catch(() => {}); P.wake = null; } $('#run').textContent = 'Start'; if (Mic.ear) Mic.ear.setExpected([]); }

function loopFrame() {
  cancelAnimationFrame(P.raf); P.raf = requestAnimationFrame(loopFrame); if (!P.running) { cancelAnimationFrame(P.raf); return; }
  const now = performance.now(); if (P.mode === 'wait') { stuck(now); const g = P.act[P.idx].t; P.t += (g - P.t) * .22; drawFall(); return; }
  const ms = P.spb * 1000, t = (now - P.t0) / ms, ahead = t + .12 / P.spb; P.t = t;
  while (P.beat * P.unit + P.grid <= ahead) {
    const bt = P.beat * P.unit + P.grid, inCount = bt < P.from - EPS, per = Math.round(P.score.full / P.unit), n = ((P.beat % per) + per) % per, d = (P.t0 + bt * ms - now) / 1000;
    const main = n % P.sub === 0, lv = n === 0 && SET.accent ? 2 : main ? 1 : 0;
    if (main && SET.flash && bt < P.end - EPS && (P.mode === 'time' || !inCount)) setTimeout(() => P.running && beatLights(n / P.sub, per / P.sub), Math.max(0, d * 1000));
    if (P.mode === 'time' && bt < P.end - EPS) { if ((SET.metro || inCount) && (inCount || !Mic.on || SET.phones)) Sound.click(lv, d); if (inCount && main) { const w = n / P.sub + 1; setTimeout(() => P.running && P.t < P.from && say('Count in: ' + w), Math.max(0, d * 1000)); } }
    if (P.mode === 'listen' && SET.metro && !inCount && bt < P.end - EPS) Sound.click(lv, d);
    P.beat++;
  }
  while (P.back < P.backing.length && P.backing[P.back].t <= ahead) { const s = P.backing[P.back++], d = (P.t0 + s.t * ms - now) / 1000; s.notes.forEach(n => Sound.note(n.midi, d, n.sound * P.spb * .96, P.mode === 'listen' ? .75 : .4)); }
  let i = P.lit; while (i + 1 < P.act.length && P.act[i + 1].t <= t + (P.mode === 'time' ? .5 : .02)) i++;
  if (i !== P.lit) { P.lit = i; if (P.mode === 'listen') { P.act[i].notes.forEach(n => kb.flash(n.midi, 'good', clamp(n.sound * ms * .85, 120, 2500))); guide(P.act[i], true); } else guide(P.act[i], SET.keys === 'on'); }
  cursor(clamp(t, P.act[0].t, P.end - EPS));
  if (P.mode === 'time') {
    const w = win(); if (Mic.ear) Mic.ear.setExpected([...new Set(P.flat.filter(f => Math.abs(f.at - (now - 90)) < 260).map(f => f.n.midi))]);
    P.flat.forEach(f => { if (!f.n.res && now > f.at + w + (Mic.on ? 260 : 20)) { f.n.res = { s: 'miss' }; paint(f.n); learn(f.n, false); if (P.t < P.end) say(`Missed ${nm(f.n)} in bar ${barNo(f.n)}. Keep going.`, 'bad'); } });
    if (P.t > P.from && $('#say').textContent.startsWith('Count')) say('Off you go.');
  }
  drawFall(); if (t > P.end + (P.mode === 'time' ? (win() + 320) / ms : .3)) { if (P.mode === 'time') finish(); else { stopPlay(); reset(); say('Your turn. Try Step by step.'); } }
}
const barNo = n => P.score.bars[n.ev.bar].num || 'the lead in';
const win = () => clamp(P.spb * 1000 * .45, 170, 380);

/* step by step */
function target(again) {
  const st = P.act[P.idx]; if (!st) return; if (!again) { P.hit = new Set(); P.miss = 0; P.since = performance.now(); P.helped = false; P.seen = performance.now(); }
  cursor(st.t); guide(st, SET.keys === 'on' || P.helped); if (Mic.ear) Mic.ear.setExpected(st.notes.map(n => n.midi)); if (!again && !P.idx) say(ask(st));
}
const ask = st => { const l = st.notes.filter(n => !P.hit.has(n.midi)); return SET.letters === 'off' && !P.helped ? 'Your turn.' : `Play ${l.map(n => SET.letters === 'all' || P.helped || know(n) < KNOWN ? nm(n) : 'the next note').filter((v, i, a) => a.indexOf(v) === i).join(' and ')}${SET.fingers && l.length === 1 ? ` with finger ${l[0].finger}` : ''}.`; };
function stuck(now) { if (P.helped || SET.keys === 'off' || now - P.since < 4000) return; P.helped = true; const st = P.act[P.idx]; st.notes.forEach(n => elOf(n).classList.add('lab')); guide(st, true); say(ask(st)); }
function where(from, to) {
  const d = to.midi - from; if (d % 12 === 0) return `Right letter, wrong place. Go ${Math.abs(d / 12) === 1 ? 'one octave' : Math.abs(d / 12) + ' octaves'} ${d > 0 ? 'up, to the right' : 'down, to the left'}.`;
  const side = d > 0 ? 'right' : 'left'; if (Math.abs(d) === 1) return `You need ${nm(to)}, the very next key to the ${side}.`;
  const w = Math.abs(keyPos(to.midi) - keyPos(from)); return Number.isInteger(w) && !isBlack(from) && !isBlack(to.midi) ? `You need ${nm(to)}, ${w === 1 ? 'one white key' : w + ' white keys'} to the ${side}.` : `You need ${nm(to)}, a bit to the ${side}.`;
}
function waitNote(midi, src, time) {
  const st = P.act[P.idx]; if (!st) return; const now = performance.now(), n = st.notes.find(z => z.midi === midi), prev = P.act[P.idx - 1];
  if (n) {
    if (P.hit.has(midi)) return; P.hit.add(midi); P.since = now; n.res = { s: P.miss || P.helped ? 'fixed' : 'ok' }; paint(n); learn(n, !P.miss && !P.helped); kb.flash(midi, 'good');
    const left = st.notes.filter(z => !P.hit.has(z.midi)); if (!left.length) { advance(); return; }
    /* a microphone can't always split a note from its own octave, so give those the benefit of the doubt */
    if (src === 'mic') { const i = P.idx, L = left.filter(z => [12, 24].some(o => P.hit.has(z.midi - o))); if (L.length) setTimeout(() => { if (P.running && P.mode === 'wait' && P.idx === i) L.forEach(z => waitNote(z.midi, 'auto', time)); }, 170); }
    say(`${nm(n)}, yes. Now add ${left.map(z => nm(z)).join(' and ')}.`, 'ok'); return;
  }
  if (src === 'mic' && prev && now - P.seen < 280 && prev.notes.some(z => z.midi === midi)) return;
  P.miss++; kb.flash(midi, 'wrong', 600); const left = st.notes.filter(z => !P.hit.has(z.midi)), to = left.reduce((a, b) => Math.abs(b.midi - midi) < Math.abs(a.midi - midi) ? b : a);
  if (!to.res) { to.res = { s: 'wrong', p: midi }; paint(to); learn(to, false); } P.extra.push({ bar: st.bar, midi }); say(`That was ${nmMidi(midi)}. ${where(midi, to)}`, 'bad'); if (P.miss >= 2 && SET.keys !== 'off') { P.helped = true; guide(st, true); elOf(to).classList.add('lab'); }
}
function advance() { const st = P.act[P.idx], clean = !P.miss && !P.helped; P.wrongs = 0; if (++P.idx >= P.act.length) { P.idx--; finish(); return; } target(); const nx = P.act[P.idx]; say(clean ? 'Yes. ' + ask(nx) : ask(nx), clean ? 'ok' : ''); }

/* in time */
function timeNote(midi, time, src) {
  if (P.t < P.from - .6) return; const w = win(); let best = null;
  P.flat.forEach(f => { if (f.n.midi !== midi || (f.n.res && f.n.res.s !== 'wrong')) return; const d = time - f.at; if (Math.abs(d) <= w && (!best || Math.abs(d) < Math.abs(best.d))) best = { f, d }; });
  if (best) {
    const tol = Mic.on ? 100 : 80, d = best.d, s = Math.abs(d) <= tol ? 'ok' : d < 0 ? 'early' : 'late'; best.f.n.res = { s, d }; paint(best.f.n); kb.flash(midi, 'good', 260); learn(best.f.n, true); say(s === 'ok' ? 'Spot on.' : `${nm(best.f.n)}, ${Math.round(Math.abs(d))} ms ${s}.`, s === 'ok' ? 'ok' : '');
    if (src === 'mic') P.flat.forEach(f => { if (!f.n.res && f.at === best.f.at && [12, 24].includes(f.n.midi - midi)) setTimeout(() => { if (P.running && !f.n.res) { f.n.res = { s, d }; paint(f.n); } }, 170); });
    return;
  }
  if (P.flat.some(f => f.n.midi === midi && Math.abs(time - f.at) < w)) return;             /* second trigger of a note already counted */
  if (P.t < P.from) return;                                                     /* still counting in */
  const near = P.flat.filter(f => !f.n.res && Math.abs(time - f.at) < 200).sort((a, b) => Math.abs(a.n.midi - midi) - Math.abs(b.n.midi - midi))[0];
  kb.flash(midi, 'wrong', 350); if (near) { near.n.res = { s: 'wrong', p: midi }; paint(near.n); learn(near.n, false); say(`That was ${nmMidi(midi)}, it should be ${nm(near.n)}.`, 'bad'); }
  else { const b = P.score.bars.find(b => P.t >= b.t && P.t < b.t + b.len); P.extra.push({ bar: b ? b.i : P.a, midi }); say(`Extra note: ${nmMidi(midi)}.`, 'bad'); }
}

function finish() {
  const mode = P.mode; stopPlay(); const ns = P.act.flatMap(s => s.notes), N = ns.length, cnt = s => ns.filter(n => n.res && s.includes(n.res.s)).length, good = cnt(['ok']), nearly = cnt(['early', 'late']), fixed = cnt(['fixed']);
  const pct = Math.round(100 * clamp(mode === 'time' ? (good + nearly * .8 - P.extra.length * .25) / N : good / N, 0, 1)), ds = ns.filter(n => n.res && n.res.d != null).map(n => n.res.d).sort((a, b) => a - b), med = ds.length ? ds[ds.length >> 1] : 0;
  let st = pct >= 90 ? 3 : pct >= 75 ? 2 : pct >= 50 || mode === 'wait' ? 1 : 0; const capped = st === 3 && (mode === 'wait' ? !P.song.lesson : P.two && P.took.hands !== 'B'); if (capped) st = 2;
  const old = starsOf(P.song.id); if (P.took.whole) keep({ stars: Math.max(old, st), best: Math.max((DB.songs[P.song.id] || {}).best || 0, pct) }); save();
  const bars = {}; ns.forEach(n => { if (!n.res || n.res.s !== 'ok') bars[n.ev.bar] = (bars[n.ev.bar] || 0) + (n.res && ['early', 'late', 'fixed'].includes(n.res.s) ? .5 : 1); }); P.extra.forEach(x => { if (mode === 'time') bars[x.bar] = (bars[x.bar] || 0) + .5; });
  const worst = Object.entries(bars).filter(b => b[1] >= 1).sort((a, b) => b[1] - a[1]).slice(0, 3).map(b => +b[0]).sort((a, b) => a - b);
  const lines = []; const missd = cnt(['miss']), wr = cnt(['wrong']);
  if (mode === 'time') { if (Math.abs(med) > 45) lines.push(`You tend to be ${Math.round(Math.abs(med))} ms ${med > 0 ? 'late' : 'early'}. ${med > 0 ? 'Look one note ahead of the marker.' : 'Breathe, and let the beat come to you.'}`); if (missd) lines.push(`${missd} ${missd === 1 ? 'note was' : 'notes were'} not heard.`); if (wr) lines.push(`${wr} wrong ${wr === 1 ? 'note' : 'notes'}.`); if (P.extra.length) lines.push(`${P.extra.length} extra ${P.extra.length === 1 ? 'note' : 'notes'}.`); }
  else { if (N - good) lines.push(`${good} of ${N} notes right first time, ${N - good} needed another go or a hint.`); }
  const conf = {}; ns.forEach(n => { if (n.res && n.res.s === 'wrong' && n.res.p != null && n.res.p !== n.midi) { const k = `${nm(n)} and ${nmMidi(n.res.p)}`; conf[k] = (conf[k] || 0) + 1; } }); const c = Object.entries(conf).sort((a, b) => b[1] - a[1])[0]; if (c && c[1] > 1) lines.push(`You mixed up ${c[0]} ${c[1]} times. Worth a look.`);
  if (capped) lines.push(mode === 'wait' ? 'Play it In time for the third star.' : 'Put both hands together for the third star.');
  const head = pct >= 95 ? 'Ka pai, that was great' : pct >= 80 ? 'Nice one' : pct >= 55 ? 'Getting there' : 'Good start', nxt = P.song.lesson || PATH.includes(P.song.id) ? byId(PATH[PATH.indexOf(P.song.id) + 1] || '') : null;
  box(`<h2>${head}</h2>${stars(st)}<div class="score3"><div><b>${pct}%</b>${mode === 'time' ? 'overall' : 'right first time'}</div>${mode === 'time' ? `<div><b>${good}</b>of ${N} spot on</div><div><b>${nearly}</b>right but early or late</div>` : ''}</div>${lines.map(l => `<p>${esc(l)}</p>`).join('')}${worst.length && N > 6 ? `<h3>Bars to work on</h3><div class="acts" style="margin-top:6px">${worst.map(b => `<button class="ghost" data-bar="${b}">Bar ${P.score.bars[b].num || 'lead in'}, slowly</button>`).join('')}</div>` : ''}
    <div class="acts"><button class="big" data-a="again">Play again</button>${mode === 'wait' && pct >= 70 ? '<button class="ghost" data-a="time">Try it in time</button>' : ''}${mode === 'time' && pct >= 85 && P.speed < 1 ? '<button class="ghost" data-a="fast">A bit faster</button>' : ''}${nxt && st ? `<button class="ghost" data-a="next">Next: ${esc(nxt.title)}</button>` : ''}<button class="ghost" data-a="look">Look at the music</button></div>`,
    e => { const b = e.target.closest('button'); if (!b) return; $('#dlg').close(); const a = b.dataset.a;
      if (b.dataset.bar) { const i = +b.dataset.bar; setBars(Math.max(0, i - 1), Math.min(P.score.bars.length - 1, i + 1)); P.speed = .6; $('#speed').value = 60; showSpeed(); say(`Bars ${$('#from').value} to ${$('#to').value} at 60%. Press Start when you're ready.`); }
      else if (a === 'again') start(); else if (a === 'time') { $('#mode [data-v=time]').click(); start(); } else if (a === 'fast') { P.speed = Math.min(1, P.speed + .1); $('#speed').value = Math.round(P.speed * 100); showSpeed(); keep({ speed: P.speed }); start(); }
      else if (a === 'next') open(nxt.id); else { say('Green is right, orange is early or late, red is wrong or missed. Tap any note for the details.'); $('#sheet').scrollTop = 0; } });
  labels();
}
function setBars(a, b) { stopPlay(); P.a = a; P.b = b; $('#from').value = a + 1; $('#to').value = b + 1; clearMarks(); shade(); reset(); }

/* falling notes */
function drawFall() {
  const c = $('#fall'); if (c.hidden || !P.score) return; const W = c.clientWidth, H = c.clientHeight, dpr = devicePixelRatio || 1; if (!W || !H) return; if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
  const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H); const cr = c.getBoundingClientRect(), kr = $('#kbCase').hidden ? cr : $('#kb').getBoundingClientRect(), X = m => kr.left - cr.left + kb.x(m) * kr.width, kw = kr.width / kb.n, lined = SET.view === 'lined', LN = lined ? linedSize(kw, H) : null, px = lined ? LN.px : H / (SET.view === 'both' ? 4 : 6), see = H / px + 1, t = P.t; P.lined = [];
  g.strokeStyle = '#ffffff22'; for (let m = 12; m < 109; m++) if (m % 12 === 0) { const x = X(m) - kw / 2; if (x < 0 || x > W) continue; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
  P.score.bars.forEach(b => { const y = H - (b.t - t) * px; if (y > 0 && y < H) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); } });
  g.textAlign = 'center'; const col = { R: '#4f9cf0', L: '#b983dd' };
  P.score.steps.forEach(s => { if (s.t > t + see || s.t < t - 9) return; s.notes.forEach(n => { const off = P.two && P.hands !== 'B' && n.hand !== P.hands, w = kw * (isBlack(n.midi) ? .56 : .84), y = H - (s.t - t) * px, h = Math.max(lined ? LN.head : 8, n.sound * px - 3); if (y - h > H || y < 0) return;
    g.globalAlpha = off || s.bar < P.a || s.bar > P.b ? .25 : 1; g.fillStyle = n.res ? (n.res.s === 'ok' ? '#3fc873' : ['early', 'late', 'fixed'].includes(n.res.s) ? '#f0a03c' : '#ef4e66') : col[n.hand]; g.beginPath(); if (g.roundRect) g.roundRect(X(n.midi) - w / 2, y - h, w, h, 6); else g.rect(X(n.midi) - w / 2, y - h, w, h); g.fill();
    g.fillStyle = '#120c09'; const fs = clamp(kw * .42, 10, 18); g.font = `800 ${fs}px Figtree,sans-serif`; let ty = y - 6; if (SET.fingers) { g.fillText(n.finger, X(n.midi), ty); ty -= fs + 2; } if ((lined || h > fs * 2.3) && (SET.letters === 'all' || (SET.letters === 'fade' && know(n) < KNOWN))) g.fillText(nm(n, false), X(n.midi), ty); g.globalAlpha = 1; }); });
  if (lined) [...P.score.steps].reverse().forEach(s => { if (s.t > t + see || s.t < t - 1.2) return; for (const hand of ['L', 'R']) { const ns = s.notes.filter(n => n.hand === hand); if (ns.length) writtenNote(g, ns, X, H - (s.t - t) * px - LN.head - 3, LN.sp, W, P.two && P.hands !== 'B' && hand !== P.hands || s.bar < P.a || s.bar > P.b, col[hand]); } });
}
/* how big to draw the written notes, and how spread out, so one never lands on top of the next */
function linedSize(kw, H) {
  const sp = clamp(kw * .22, 7, 12), fs = clamp(kw * .42, 10, 18), head = (SET.fingers ? fs + 2 : 0) + (SET.letters !== 'off' ? fs + 2 : 0) + 8, st = P.score.steps, gaps = st.slice(1).map((s, i) => s.t - st[i].t).filter(v => v > .2).sort((a, b) => a - b), gap = gaps[Math.floor(gaps.length * .15)] || 1;
  return { sp, head, px: clamp((head + 8.5 * sp) / gap, H / 5, Math.max(H / 5, H / 1.25)) };
}
const inkOf = {}, ink = k => inkOf[k] || (inkOf[k] = new Path2D(GLYPHS[k].d));
/* the notes one hand strikes together, on a slip of stave. Each head sits right over its own key */
function writtenNote(g, ns, X, bottom, sp, W, dim, color) {
  const R = ns[0].hand === 'R', ref = R ? 38 : 26, mid = ref - 4, ev = ns[0].ev, d = ev.d, dot = [6, 3, 1.5, .75, .375].some(v => Math.abs(v - d) < .01), base = dot ? d / 1.5 : d, whole = base >= 4, open = base >= 2, rx = .8 * sp, xs = ns.map(n => X(n.midi)), ds = ns.map(n => n.dia), hiD = Math.max(...ds), loD = Math.min(...ds);
  const up = (hiD + loD) / 2 < mid, y0 = y => bottom - 3 - (y - low) * sp / 2, stemTo = whole ? null : up ? hiD + 6.4 : loD - 6.4, low = Math.min(ref - 8, loD - 1.2, stemTo ?? 99) - .4, high = Math.max(ref, hiD + 1.2, stemTo ?? -99) + .4;
  const acc = ns.map(n => n.alter ? n.alter === 1 ? 'sharp' : 'flat' : n.showAcc ? 'nat' : ''), a = Math.min(...xs) - rx - (acc.some(Boolean) ? 1.5 : .4) * sp - 2.5 * sp, b = Math.max(...xs) + rx + (dot || !whole && base < 1 ? 1.3 : .6) * sp;
  const top = y0(high) - 3; if (top > g.canvas.clientHeight || bottom < 0) return;
  const glyph = (k, x, y, z = 1) => { g.save(); g.translate(x, y); g.scale(sp / 250 * z, -sp / 250 * z); g.fill(ink(k)); g.restore(); };
  g.save(); g.globalAlpha = dim ? .3 : 1; g.fillStyle = '#fffaf2'; g.strokeStyle = color; g.lineWidth = 2; g.beginPath(); if (g.roundRect) g.roundRect(a, top, b - a, bottom - top, 5); else g.rect(a, top, b - a, bottom - top); g.fill(); g.stroke();
  g.strokeStyle = '#8b827d'; g.lineWidth = 1; for (let i = 0; i < 5; i++) { const y = y0(ref - 2 * i); g.beginPath(); g.moveTo(a + 1, y); g.lineTo(b - 1, y); g.stroke(); }
  g.fillStyle = g.strokeStyle = '#17120f'; if (R) glyph('gclef', a + .25 * sp, y0(ref - 6), .8); else glyph('fclef', a + .25 * sp, y0(ref - 2), .8);
  ns.forEach((n, i) => {
    const x = xs[i], y = y0(n.dia); P.lined.push({ n, x, y, bottom }); g.lineWidth = 1; g.strokeStyle = '#5d5450';
    for (let q = ref + 2; q <= n.dia; q += 2) { g.beginPath(); g.moveTo(x - rx - 3, y0(q)); g.lineTo(x + rx + 3, y0(q)); g.stroke(); } for (let q = ref - 10; q >= n.dia; q -= 2) { g.beginPath(); g.moveTo(x - rx - 3, y0(q)); g.lineTo(x + rx + 3, y0(q)); g.stroke(); }
    const r = n.res, c = !r ? '#17120f' : r.s === 'ok' ? '#15803d' : ['early', 'late', 'fixed'].includes(r.s) ? '#b45309' : '#c0162f'; g.fillStyle = g.strokeStyle = c; g.beginPath(); g.ellipse(x, y, open ? rx * .92 : rx, open ? .5 * sp : .6 * sp, whole ? 0 : -.24, 0, 7); if (open) { g.lineWidth = .24 * sp; g.stroke(); } else g.fill();
    g.fillStyle = g.strokeStyle = '#17120f'; if (acc[i]) glyph(acc[i], x - rx - 1.25 * sp, y); if (dot) { g.beginPath(); g.arc(x + rx + .5 * sp, y - ((ref - n.dia) % 2 === 0 ? sp / 2 : 0), .2 * sp, 0, 7); g.fill(); }
  });
  /* one stem each, as the heads are spread out over their keys. A beam joins them so a chord still reads as one */
  if (!whole) { const e = y0(stemTo), k = up ? .94 : -.94; g.lineWidth = Math.max(1.3, .13 * sp); xs.forEach((x, i) => { g.beginPath(); g.moveTo(x + rx * k, y0(ds[i])); g.lineTo(x + rx * k, e); g.stroke(); }); if (xs.length > 1) { g.beginPath(); g.moveTo(Math.min(...xs) + rx * k, e); g.lineTo(Math.max(...xs) + rx * k, e); g.stroke(); } if (base < 1) glyph((base < .5 ? 'f16' : 'f8') + (up ? 'u' : 'd'), (up ? Math.max(...xs) : Math.min(...xs)) + rx * k, e); }
  g.restore();
}

/* ---------- notes coming in, from anywhere ---------- */
const sounding = {};
function press(midi, src, time = performance.now(), vel = .8) {
  Sound.start(); touchTime(); if (src !== 'mic') { const K = R.on ? rKb : kb; K.cls(midi, 'down'); if (src !== 'midi' || SET.midiSound) { if (sounding[midi]) sounding[midi].stop(); sounding[midi] = Sound.note(midi, 0, 4, vel); } }
  if (R.on) { answer(midi, src); return; }
  if (!P.running || $('#dlg').open) return; if (P.mode === 'wait') waitNote(midi, src, time); else if (P.mode === 'time') timeNote(midi, time, src);
}
function release(midi) { kb.cls(midi, 'down', false); rKb.cls(midi, 'down', false); if (sounding[midi]) { sounding[midi].stop(); delete sounding[midi]; } }
Mic.onNote = e => { if (L.heard) { L.heard(e); return; } if (!SET.phones && performance.now() < Sound.busyUntil + 120 || (P.running && P.mode === 'listen')) return; press(e.midi, 'mic', e.time - SET.delay); };
let lvT = 0; Mic.onLevel = v => { const n = performance.now(); if (n - lvT < 60) return; lvT = n; const p = clamp(Math.sqrt(v) * 2.2, 0, 1); $('#micBtn').style.setProperty('--lv', p); if (L.level) L.level(p); };
MidiIn.onNote = e => press(e.midi, 'midi', e.time, e.vel); MidiIn.onOff = release; MidiIn.onChange = () => { micLabel(); if (L.midi) L.midi(); };
Mic.onStop = micLabel;
function micLabel() { const b = $('#micBtn'); b.classList.toggle('on', Mic.on || MidiIn.on); $('#menuBtn').classList.toggle('mic', Mic.on || MidiIn.on); const s = innerWidth < 860; b.setAttribute('aria-label', 'Set up listening'); b.textContent = Mic.on ? (s ? 'Mic on' : 'Listening') : MidiIn.on ? (s ? 'Piano on' : 'Keyboard connected') : s ? 'Set up' : 'Set up listening'; }
const TYPE = 'awsedftgyhujkolp;'; addEventListener('keydown', e => {
  if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName) && e.target.type !== 'range' && e.target.type !== 'checkbox' || e.ctrlKey || e.metaKey || e.altKey || $('#dlg').open || !$('#home').hidden) return;
  if (e.key === ' ' && !$('#play').hidden) { e.preventDefault(); if (!e.repeat) start(); return; } if (e.key === 'Escape') { home(); return; } if (PL.on) { PL.key(e); return; } if (!$('#signs').hidden) return;
  const i = TYPE.indexOf(e.key.toLowerCase()); if (i >= 0 && !e.repeat) press(60 + i + shiftBase(), 'type'); });
addEventListener('keyup', e => { const i = TYPE.indexOf(e.key.toLowerCase()); if (i >= 0) [-24, -12, 0, 12].forEach(o => { if (sounding[60 + i + o]) release(60 + i + o); }); });
const shiftBase = () => !R.on && P.score && P.hands === 'L' ? -12 : 0;

/* ---------- dialogs ---------- */
const L = {};
function box(html, onclick) { const d = $('#dlg'); d.innerHTML = html; d.onclick = onclick; d.onclose = () => { L.heard = L.level = L.midi = null; }; if (!d.open) d.showModal(); }
function alertBox(t, m) { box(`<h2>${esc(t)}</h2><p>${esc(m)}</p><div class="acts"><button class="big">OK</button></div>`, e => { if (e.target.closest('button')) $('#dlg').close(); }); }
function lessonBox(s) { box(`<h2>${esc(s.title)}</h2>${s.say.map(p => `<p>${esc(p)}</p>`).join('')}<div class="acts"><button class="big" data-go>Try it</button><button class="ghost" data-hear>Hear it first</button></div>`, e => { const b = e.target.closest('button'); if (!b) return; $('#dlg').close(); $(`#mode [data-v=${'hear' in b.dataset ? 'listen' : P.mode === 'listen' ? 'wait' : P.mode}]`).click(); start(); }); }
function micError(e) {
  if (e.message === 'nomic') return location.protocol === 'file:' ? 'This browser will not share the microphone with a page opened from a file. Open the app in Chrome or Edge, or use a web address starting with https.' : 'This browser will not share the microphone here. It needs an address starting with https.';
  if (e.name === 'NotAllowedError' || e.name === 'SecurityError') return 'The microphone is blocked. Look for the microphone or lock symbol by the address bar, choose Allow, then try again.';
  if (e.name === 'NotFoundError') return 'No microphone was found on this device.'; return 'The microphone would not start. Another app may be using it. ' + (e.message || '');
}
/* the ear keeps matching itself to this piano as you play, and remembers it */
const tuneSay = () => { const T = SET.tuned, c = Math.round(SET.cents + (T && T.n >= 6 ? T.all : 0)), n = T ? Object.keys(T.keys).length : 0; return !SET.cents && !(T && T.n >= 6) ? 'The app matches itself to your piano\'s tuning while you play. If your piano is well out of tune, use the button above.' : `Your piano is ${Math.abs(c) < 4 ? 'in tune' : `${Math.abs(c)} cents ${c < 0 ? 'flat' : 'sharp'}`}, and the app allows for it.${n ? ` It has learned ${n} ${n === 1 ? 'key' : 'keys'} so far, and carries on as you play.` : ''}`; };
let tuneT = 0; Mic.onTune = T => { SET.tuned = T; if (performance.now() - tuneT > 4000) { tuneT = performance.now(); save(); } };
function listenBox(err = '') {
  Sound.start(); stopPlay(); if (P.score) reset();
  box(`<h2>How should I listen?</h2>${err ? `<p class="err">${esc(err)}</p>` : ''}
    <h3>Any piano, with the microphone</h3>${Mic.on ? `<div class="meter"><i id="lv"></i></div><p class="heard" id="hd">Play a note</p><p id="hc">Play single notes and check the name matches. Talking in the room is fine, as long as the piano is the louder one.</p><div class="acts"><button class="ghost" data-a="tune">Start tuning again</button><button class="ghost" data-a="off">Turn microphone off</button></div><p id="tn">${tuneSay()}</p>` : '<p>Put the phone, tablet or laptop on or beside the piano. Nothing is recorded, and nothing leaves this device.</p><div class="acts"><button class="big" data-a="mic">Use the microphone</button></div>'}
    <label class="c"><input type="checkbox" id="phones" ${SET.phones ? 'checked' : ''}>I'm wearing headphones, so play sound while listening</label>
    <h3>A digital piano, with a cable or Bluetooth</h3><p id="mn"></p><div class="acts"><button class="ghost" data-a="midi">Look for my keyboard</button></div>
    <label class="c"><input type="checkbox" id="midiSound" ${SET.midiSound ? 'checked' : ''}>My keyboard makes no sound of its own, use the app's piano</label>
    <h3>No piano handy</h3><p>Tap the keys on the screen, or type on the letter keys. A is C, S is D, D is E, and so on.</p>
    <h3>Timing</h3><p>If you always show as late or early when you know you were on the beat, slide this.</p><label class="f"><span>Take off <output id="dl">${SET.delay} ms</output></span><input id="delay" type="range" min="-100" max="250" step="5" value="${SET.delay}"></label>
    <div class="acts"><button class="big" data-a="done">Done</button></div>`,
    async e => { const b = e.target.closest('button'); if (!b) return; const a = b.dataset.a;
      if (a === 'done') $('#dlg').close(); else if (a === 'mic') { b.disabled = true; b.textContent = 'Asking the browser'; try { await Mic.start(SET.cents, SET.tuned); micLabel(); listenBox(); } catch (x) { listenBox(micError(x)); } } else if (a === 'off') { Mic.stop(); micLabel(); listenBox(); }
      else if (a === 'midi') { try { await MidiIn.start(); micLabel(); L.midi(true); } catch (x) { $('#mn').textContent = x.message === 'nomidi' ? 'This browser cannot talk to digital pianos. Chrome or Edge can. The microphone works too.' : 'The browser blocked the keyboard connection. Allow MIDI devices for this page and try again.'; } }
      else if (a === 'tune') { const got = []; Mic.ear.cents = 0; Mic.ear.retune(); SET.tuned = null; $('#tn').textContent = 'Play the A above middle C five times, a second apart.'; L.tune = c => { got.push(c); $('#tn').textContent = `Heard ${got.length} of 5.`; if (got.length === 5) { got.sort((x, y) => x - y); L.tune = null; const c = Math.round(got[2]); SET.cents = Math.abs(c) < 6 ? 0 : c; Mic.ear.cents = SET.cents; save(); $('#tn').textContent = SET.cents ? `Done. Your piano is ${Math.abs(c)} cents ${c < 0 ? 'flat' : 'sharp'}, and the app now allows for it.` : 'Done. Your piano is in tune.'; } }; } });
  L.level = p => { const l = $('#lv'); if (l) l.style.width = p * 100 + '%'; };
  L.heard = e => { const h = $('#hd'); if (!h) return; h.textContent = nm(spell(e.midi)); $('#hc').textContent = Math.abs(e.cents) > 35 ? 'A bit off standard tuning. Use the button below to match your piano.' : 'If the name matches the key you played, you are good to go.'; if (L.tune) { const c = (e.midi - 69) * 100 + e.cents; if (Math.abs(c) <= 160) L.tune(c); else $('#tn').textContent = `That sounded like ${nm(spell(e.midi))}. Play the A above middle C.`; } };
  L.midi = asked => { const m = $('#mn'); if (m) m.textContent = MidiIn.names.length ? 'Connected: ' + MidiIn.names.join(', ') + '.' : asked ? 'Nothing found. Check the cable, turn the piano on, then look again.' : 'This is the most exact way. Every note, every chord, no guessing.'; }; L.midi(false); L.tune = null;
  $('#phones').onchange = e => { SET.phones = e.target.checked; save(); if (P.score) options(); }; $('#midiSound').onchange = e => { SET.midiSound = e.target.checked; save(); }; $('#delay').oninput = e => { SET.delay = +e.target.value; $('#dl').textContent = SET.delay + ' ms'; save(); };
}

/* ---------- your own songs ---------- */
const ownSong = o => o.src ? { ...arrange(o.src, o.opt, { id: o.id, title: o.title, by: o.by, level: 0 }), src: o.src } : midiToSong(o.mid, o.r, o.l, { id: o.id, title: o.title, by: o.by, level: 0 });
async function importMidi(file) {
  let mid; try { mid = readMidi(await file.arrayBuffer()); } catch (e) { alertBox('That file did not work', e.message || 'It may be damaged.'); return; }
  const T = mid.tracks, ord = T.map((t, i) => i).sort((a, b) => T[b].notes.length - T[a].notes.length).slice(0, 2).sort((a, b) => T[b].avg - T[a].avg), one = T.length === 1;
  const o = (sel, x) => T.map((t, i) => `<option value="${i}" ${i === sel ? 'selected' : ''}>${esc(t.name)}, ${t.notes.length} notes, around ${noteName(spell(Math.round(t.avg)), SET.names, true)}</option>`).join('') + x;
  box(`<h2>Add this song</h2><label class="f">Name<input id="iName" type="search" value="${esc(file.name.replace(/\.midi?$/i, '').replace(/[_-]+/g, ' '))}"></label><label class="f">Right hand<select id="iR">${o(ord[0], '')}</select></label><label class="f">Left hand<select id="iL"><option value="split" ${one ? 'selected' : ''}>Split at middle C, low notes go to the left hand</option><option value="none">Leave out</option>${o(one ? -1 : ord[1], '')}</select></label><p>For a pop song, pick the tune or vocal track for the right hand. Rhythms are rounded to the nearest semiquaver, so very fancy ones get simplified.</p><div class="acts"><button class="big" data-a="add">Add song</button><button class="ghost" data-a="no">Cancel</button></div>`, e => {
    const b = e.target.closest('button'); if (!b) return; if (b.dataset.a === 'no') { $('#dlg').close(); return; }
    const sh = n => ({ m: n.m, t: +n.t.toFixed(3), d: +n.d.toFixed(3) }), r = T[+$('#iR').value].notes.map(sh), lv = $('#iL').value, title = $('#iName').value.trim() || 'My song'; let rr = r, ll = [];
    if (lv === 'split') { rr = r.filter(n => n.m >= 60); ll = r.filter(n => n.m < 60); if (!rr.length) { rr = ll; ll = []; } } else if (lv !== 'none') ll = T[+lv].notes.map(sh);
    const s = { id: 'own' + Date.now(), own: true, title, by: 'Added by you', level: 0, bpm: mid.bpm, meter: mid.meter, mid: { bpm: mid.bpm, meter: mid.meter, key: mid.key }, r: rr, l: ll };
    try { buildScore(ownSong(s)); } catch (x) { alertBox('That song could not be written out', x.message); return; }
    DB.own.unshift(s); const ok = save(); $('#dlg').close(); open(s.id); if (!ok) say('Added for now, but this browser has no room to keep it.', 'bad'); });
}

/* ---------- sheet music from any song ---------- */
const mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const ytLink = u => { try { const x = new URL(u.trim()); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch (e) { return ''; } };
const Mk = { title: '', link: '' };
function makeBox(err = '') {
  const tab = Capture.canShare(), hadMic = Mic.on; if (hadMic) { Mic.stop(); micLabel(); }
  box(`<h2>Turn a song into sheet music</h2>${err ? `<p class="err">${esc(err)}</p>` : ''}
    <label class="f">Name of the song<input id="mName" type="search" placeholder="Megalovania, Undertale" value="${esc(Mk.title)}"></label>
    <label class="f">YouTube link, if you have one<input id="mLink" type="url" placeholder="https://www.youtube.com/watch?v=" value="${esc(Mk.link)}"></label>
    <div class="acts" style="margin-top:8px"><a class="ghost" id="mOpen" target="_blank" rel="noopener noreferrer">Open the video</a><a class="ghost" id="mFind" target="_blank" rel="noopener noreferrer">Find a piano version on YouTube</a></div>
    <p>A <b>solo piano</b> version gives by far the best result. Songs with drums and singing work too, but expect more to tidy up.</p>
    ${tab ? `<h3>From a browser tab, like YouTube</h3><ol><li>Open the video, skip any ad, and pause it at the start.</li><li>Come back here and press the button. Pick that tab, and make sure <b>Also share tab audio</b> is on.</li><li>Press play on the video. Come back here when it ends.</li></ol><div class="acts"><button class="big" data-a="tab">Share the tab's sound</button></div>` : `<h3>From YouTube on this device</h3><p>This browser can't share a tab's sound. Chrome or Edge on a computer can. Or play the song on another device and use the microphone.</p>`}
    <h3>Other ways</h3><div class="acts" style="margin-top:6px"><label class="file ghost" style="min-height:44px;padding:0 16px">Open a sound file<input id="mFile" type="file" accept="audio/*,video/mp4,video/webm,.mp3,.wav,.m4a,.ogg,.flac"></label><button class="ghost" data-a="mic">Listen through the microphone</button><button class="ghost" data-a="no">Cancel</button></div>
    <p style="font-size:15px;color:var(--soft)">It all happens on this device. The sound is thrown away once the notes are written. Songs belong to the people who made them, so keep the music for your own practice.</p>`,
    async e => { const b = e.target.closest('button'); if (!b) return; const a = b.dataset.a; if (a === 'no') { $('#dlg').close(); return; } b.disabled = true; try { await Capture.start(a); recordBox(a); } catch (x) { makeBox(x.message === 'nosound' ? 'No sound came with that tab. Try again, choose the tab itself, not a window, and turn on Also share tab audio.' : a === 'tab' ? (x.name === 'NotAllowedError' ? 'Nothing was shared. Press the button again when you are ready.' : 'The browser would not share that. ' + (x.message || '')) : micError(x)); } });
  const sync = () => { Mk.title = $('#mName').value; Mk.link = $('#mLink').value; const l = ytLink(Mk.link), o = $('#mOpen'), f = $('#mFind'); o.hidden = !l; if (l) o.href = l; f.hidden = !Mk.title.trim(); f.href = 'https://www.youtube.com/results?search_query=' + encodeURIComponent(Mk.title.trim() + ' piano solo'); }; sync(); $('#mName').oninput = $('#mLink').oninput = sync;
  $('#mFile').onchange = async e => { const f = e.target.files[0]; if (!f) return; if (!Mk.title.trim()) Mk.title = f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '); try { const [x, r] = await Capture.file(f); if (x.length < r * 2) throw 0; trimBox(x, r); } catch (z) { makeBox('That file could not be opened as sound. Try an mp3 or wav.'); } };
}
function recordBox(kind) {
  Capture.onDone = (x, r) => { if (!$('#dlg').open) return; if (x.length < r * 3) makeBox(x.length ? 'That was too short. I need at least a few seconds.' : 'I did not hear anything. Check the video is playing, and that its sound was shared.'); else trimBox(x, r); };
  box(`<h2>${kind === 'tab' ? 'Now press play on the video' : 'Now play the song'}</h2><div class="meter"><i id="lv"></i></div><p class="heard" id="mT">Waiting for sound</p><p>${kind === 'tab' ? 'Let it play right through, or as much as you want to learn. Leave this tab open, then come back here.' : 'Put this device close to the speaker and keep the room quiet.'} It stops by itself after six seconds of quiet, or after eight minutes.</p><div class="acts"><button class="big" data-a="stop">That's enough, stop</button><button class="ghost" data-a="no">Cancel</button></div>`, e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.a === 'stop') Capture.finish(); else { Capture.halt(); $('#dlg').close(); } });
  $('#dlg').onclose = () => Capture.halt(); let last = 0; Capture.onLevel = (p, s) => { const n = performance.now(); if (n - last < 80) return; last = n; const l = $('#lv'), t = $('#mT'); if (l) l.style.width = Math.sqrt(p) * 100 + '%'; if (t && s) t.textContent = 'Listening, ' + mmss(s); };
}
function trimBox(x, r) {
  const D = x.length / r; let busy = false, src = null; const quiet = () => { if (src) { try { src.stop(); } catch (e) {} src = null; } };
  box(`<h2>Which part?</h2><p>Use the lot, or just the bit you want to learn. A minute is plenty to start with.</p><canvas id="wave"></canvas><label class="f"><span>From <output id="tA"></output></span><input id="rA" type="range" min="0" max="${D}" step="0.1" value="0"></label><label class="f"><span>To <output id="tB"></output></span><input id="rB" type="range" min="0" max="${D}" step="0.1" value="${D}"></label><div class="meter" id="pg" hidden><i></i></div><p id="pm"></p><div class="acts"><button class="big" data-a="go">Write the music</button><button class="ghost" data-a="hear">Play from there</button><button class="ghost" data-a="back">Start over</button></div>`, async e => {
    const b = e.target.closest('button'); if (!b || busy) return; const a = b.dataset.a; quiet(); if (a === 'back') { makeBox(); return; } const A = +$('#rA').value, B = +$('#rB').value;
    if (a === 'hear') { const c = Sound.ctx, bf = c.createBuffer(1, x.length, r); bf.copyToChannel(x, 0); src = c.createBufferSource(); src.buffer = bf; src.connect(c.destination); src.start(0, A, Math.max(.5, Math.min(12, B - A))); return; }
    if (B - A < 3) { $('#pm').textContent = 'Choose at least three seconds.'; return; } busy = true; $('#dlg').querySelectorAll('button,input').forEach(z => { z.disabled = true; }); $('#pg').hidden = false; $('#pm').textContent = 'Listening for the notes. This takes a little while.';
    try { const s = await writeOut(x.slice(Math.round(A * r), Math.round(B * r)), r, p => { const i = $('#pg i'); if (i) i.style.width = p * 100 + '%'; }); if (!$('#dlg').open) return;
      const song = { id: 'own' + Date.now(), own: true, fresh: true, title: Mk.title.trim() || 'My song', by: 'Written out by the app', level: 0, link: ytLink(Mk.link), src: s, opt: { level: 'simple', mul: 1, shift: 0, meter: s.meter, easy: true, cut: [] } }; buildScore(ownSong(song));
      DB.own.unshift(song); const ok = save(); Mk.title = Mk.link = ''; $('#dlg').close(); open(song.id); if (!ok) say('Added for now, but this browser has no room to keep it. Remove an old song to make space.', 'bad');
    } catch (z) { makeBox(z.message || 'Something went wrong. Try a shorter part.'); } });
  $('#dlg').onclose = quiet;
  const draw = () => { const A = +$('#rA').value, B = +$('#rB').value; $('#tA').textContent = mmss(A); $('#tB').textContent = mmss(B); const c = $('#wave'), w = c.width = c.clientWidth * 2, h = c.height = 160, g = c.getContext('2d'), n = Math.floor(w / 8), st = Math.floor(x.length / n); for (let i = 0; i < n; i++) { let p = 0; for (let k = i * st; k < (i + 1) * st; k += 37) p = Math.max(p, Math.abs(x[k])); const t = i / n * D; g.fillStyle = t >= A && t <= B ? '#a3142e' : '#cfc4bc'; const q = Math.max(4, Math.sqrt(p) * h * .9); g.fillRect(i * 8, (h - q) / 2, 5, q); } }; $('#rA').oninput = $('#rB').oninput = draw; draw();
}
/* change how the written music comes out, live */
function adjust() {
  const s = P.song, o = s.opt, up = q => { Object.assign(o, q); if (!('level' in q || 'cut' in q)) o.cut = []; save(); const pk = P.hands; stopPlay(); P.pick = null; P.score = buildScore(ownSong(s)); s.bpm = P.score.song.bpm; s.meter = P.score.song.meter; const hasL = P.score.L.some(e => !e.rest); P.two = hasL; P.hands = hasL ? pk : 'R'; $('#hands').hidden = !hasL; P.a = 0; P.b = P.score.bars.length - 1; $('#from').value = 1; $('#to').value = $('#to').max = $('#from').max = P.b + 1; showSpeed(); layout(); adjust(); say('Updated. Have a listen.'); };
  const n = P.pick, el = $('#adj'); el.innerHTML = `<div class="seg" id="aL" role="group" aria-label="How much to write"></div><label>Beats in a bar<select id="aM">${[4, 3, 2].map(m => `<option ${m === o.meter ? 'selected' : ''}>${m}</option>`).join('')}</select></label><div class="seg" id="aT" role="group" aria-label="Beat"></div><button class="ghost" id="aS">Move bar lines one beat</button><label><input type="checkbox" id="aE" ${o.easy ? 'checked' : ''}>Move to an easy key</label>${n ? `<button class="ghost" id="aX">Remove this ${nm(n)}</button>` : ''}${o.cut.length ? '<button class="ghost" id="aU">Put the last one back</button>' : ''}${s.link ? `<a class="ghost" href="${esc(s.link)}" target="_blank" rel="noopener noreferrer">Open the video</a>` : ''}<p>If the counting feels wrong, try Half or Double, or move the bar lines. Tap a wrong note to remove it. An easy key has few black keys, but it won't match the video if you play along.</p>`;
  seg($('#aL'), [['tune', 'Just the tune'], ['simple', 'Tune and bass'], ['full', 'Everything']], o.level, v => up({ level: v })); seg($('#aT'), [['0.5', 'Half the beats'], ['1', 'As heard'], ['2', 'Double']], String(o.mul), v => up({ mul: +v })); $('#aM').onchange = e => up({ meter: +e.target.value }); $('#aS').onclick = () => up({ shift: (o.shift + 1) % o.meter }); $('#aE').onchange = e => up({ easy: e.target.checked });
  if (n) $('#aX').onclick = () => up({ cut: [...o.cut, Math.round(n.ev.t * 4) + ':' + n.midi] }); if (o.cut.length) $('#aU').onclick = () => up({ cut: o.cut.slice(0, -1) });
}

/* ---------- reading practice ---------- */
const SETS = { five: ['C to G', [60, 62, 64, 65, 67]], treble: ['Treble stave', [60, 62, 64, 65, 67, 69, 71, 72, 74, 76, 77, 79, 81]], bass: ['Bass stave', [40, 41, 43, 45, 47, 48, 50, 52, 53, 55, 57, 59, 60]], all: ['Both', null] };
SETS.all[1] = [...SETS.bass[1], ...SETS.treble[1].slice(1)];
const R = { on: false, run: 0, right: 0, tries: 0 };
const rKb = new Keyboard($('#rKb'), m => press(m, 'touch'), release);
function reading() {
  stopPlay(); show('read'); R.on = true; R.run = R.right = R.tries = 0; Sound.start();
  seg($('#rSet'), Object.entries(SETS).map(([k, v]) => [k, v[0]]), SET.read, v => { SET.read = v; save(); R.last = null; setup(); });
  const setup = () => { const s = SETS[SET.read][1]; $('#rKb').className = 'kb'; $('#rKb').style.setProperty('--kh', clamp(innerHeight * .19, 74, 160) + 'px'); rKb.range(Math.min(...s), Math.max(...s), innerWidth > 700 ? 15 : 8); $('#rBtns').innerHTML = [0, 1, 2, 3, 4, 5, 6].map(l => `<button data-l="${l}">${SET.names === 'doremi' ? SOLFEGE[l] : LETTERS[l]}</button>`).join(''); ask1(); }; setup();
}
function ask1() {
  const s = SETS[SET.read][1].filter(m => m !== R.last), w = s.map(m => 1 / (1 + know(spell(m)) * .8)); let r = Math.random() * w.reduce((a, b) => a + b, 0), i = 0; while (i < s.length - 1 && (r -= w[i]) > 0) i++;
  const m = R.last = s[i], n = spell(m), left = SET.read === 'bass' || (m < 60 && SET.read === 'all'), k = `${LETTERS[n.letter]}${n.oct}w`, sc = buildScore({ id: 'r', title: 'one note to read', key: 0, meter: [4, 4], bpm: 60, rh: left ? 'rw' : k, lh: SET.read === 'bass' || SET.read === 'all' ? (left ? k : 'rw') : '' });
  const sp = clamp(innerHeight * (sc.L.length ? .021 : .032), 9, 24); const w2 = Math.min(innerWidth - 20, 14 * sp), eng = engrave(sc, w2, sp, { names: SET.names }); $('#rSheet').innerHTML = eng.svg.replace(/<path class="rest"[^>]*>/g, ''); R.n = (left ? sc.L : sc.R)[0].notes[0]; R.miss = 0; R.at = performance.now(); if (Mic.ear) Mic.ear.setExpected([m]);
  $('#rStat').textContent = R.tries ? `${R.right} of ${R.tries} right first time, ${R.run} in a row` : 'Play it, tap a key or pick its name'; $('#rSay').textContent = 'What note is this?'; $('#rSay').className = '';
}
function answer(midi, src, letter) {
  if (!R.n || R.wait) return; const n = R.n, ok = letter != null ? letter === n.letter : midi === n.midi, say2 = (t, c) => { $('#rSay').textContent = t; $('#rSay').className = c; };
  if (ok) { const sec = ((performance.now() - R.at) / 1000).toFixed(1); R.tries++; if (!R.miss) { R.right++; R.run++; } else R.run = 0; learn(n, !R.miss); DB.days[dayKey()] = DB.days[dayKey()] || 1; save(); $('#rSheet .n').classList.add('ok', 'lab'); rKb.flash(n.midi, 'good', 600); if (letter != null) { Sound.start(); Sound.note(n.midi, 0, .8); } say2(`Yes, ${nm(n)}. ${sec} seconds.`, 'ok'); R.wait = true; setTimeout(() => { R.wait = false; if (R.on) ask1(); }, R.miss ? 1300 : 750); return; }
  R.miss++; if (midi != null) rKb.flash(midi, 'wrong', 500); if (R.miss >= 2) { $('#rSheet .n').classList.add('lab'); rKb.flash(n.midi, 'nR', 1500); }
  say2(letter != null ? `Not ${SET.names === 'doremi' ? SOLFEGE[letter] : LETTERS[letter]}. ${R.miss >= 2 ? `It is ${nm(n)}.` : 'Count up from a line you know.'}` : `That was ${nm(spell(midi))}. ${R.miss >= 2 ? where(midi, n) : Math.abs(midi - n.midi) % 12 ? `The note is ${n.midi > midi ? 'higher' : 'lower'}.` : 'Right letter, wrong octave.'}`, 'bad');
}

/* ---------- wiring ---------- */
$('#home').addEventListener('click', e => { const b = e.target.closest('[data-id]'), r = e.target.closest('[data-rm]'); if (b) open(b.dataset.id); if (r) { const s = byId(r.dataset.rm); box(`<h2>Remove this song?</h2><p>${esc(s.title)} and its stars will be gone from this device.</p><div class="acts"><button class="big" data-y>Remove</button><button class="ghost">Keep it</button></div>`, x => { const c = x.target.closest('button'); if (!c) return; if ('y' in c.dataset) { DB.own = DB.own.filter(o => o.id !== s.id); delete DB.songs[s.id]; save(); list(); } $('#dlg').close(); }); } });
$('#find').oninput = list; seg($('#lev'), [['all', 'All'], ['1', 'Easy'], ['2', '2'], ['3', '3'], ['4', 'Hard'], ['own', 'Mine']], 'all', v => { lev = v; list(); });
$('#midiFile').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) importMidi(f); };
$('#toRead').onclick = reading; wireSigns(); $('#learnL').onclick = e => { const b = e.target.closest('[data-learn]'); if (b) ({ read: reading, place: () => placing(), mixed: () => { show('signs'); Sg.t = null; quiz(TOPICS.flatMap(t => t.signs)); } })[b.dataset.learn](); }; $('#make').onclick = () => makeBox(); $('#tweak').onclick = e => { const o = $('#adj'); o.hidden = !o.hidden; e.currentTarget.setAttribute('aria-expanded', !o.hidden); layout(); }; $('#back').onclick = $('#rBack').onclick = home; $('#run').onclick = start; $('#menuBtn').onclick = () => fold(!P.slim); $$('.metBtn').forEach(b => { b.onclick = metroBox; }); $$('[data-listen]').forEach(b => { b.onclick = () => listenBox(); });
$('#speed').oninput = e => { P.speed = e.target.value / 100; showSpeed(); keep({ speed: P.speed }); if (P.running && P.mode !== 'wait') { stopPlay(); reset(); say('Speed changed. Press Start.'); } };
$('#from').onchange = $('#to').onchange = () => { const n = P.score.bars.length; let a = clamp(Math.round(+$('#from').value) || 1, 1, n), b = clamp(Math.round(+$('#to').value) || n, 1, n); if (b < a) [a, b] = [b, a]; setBars(a - 1, b - 1); };
$('#more').onclick = e => { const o = $('#opts'); o.hidden = !o.hidden; e.currentTarget.setAttribute('aria-expanded', !o.hidden); if (P.score) { layout(); } };
$('#opts').onchange = e => { const k = e.target.dataset.k; if (!k) return; SET[k] = e.target.type === 'checkbox' ? e.target.checked : k === 'size' ? +e.target.value : k === 'hand' ? { true: true, false: false, side: 'side' }[e.target.value] : e.target.value; save(); options(); layout(); };
$('#sheet').addEventListener('click', e => { const g = e.target.closest('.n'); if (g && !P.running) { const n = nodeNote(g); say(explain(n)); P.pick = n; if (P.song.src) adjust(); Sound.start(); Sound.note(n.midi, 0, .8); kb.flash(n.midi, 'good', 500); } });
$('#rBtns').onclick = e => { const b = e.target.closest('button'); if (b) answer(null, 'btn', +b.dataset.l); };
document.addEventListener('visibilitychange', () => { if (document.hidden && P.running) { stopPlay(); reset(); say('Paused while you were away. Press Start.'); } if (document.hidden) save(); });
let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { heroSize(); micLabel(); if (P.score && !$('#play').hidden) { const was = P.small; fold(); if (was !== P.small) P.slim = P.small || SET.slim; fold(); layout(); } else if (PL.on) { plDraw(); if (PL.lv.keys) plKeys(); } else if (R.on) { const s = SETS[SET.read][1]; rKb.range(Math.min(...s), Math.max(...s), innerWidth > 700 ? 15 : 8); } }, 150); });
function heroSize() { $('#heroKb').style.setProperty('--kh', clamp(innerWidth * .15, 100, 210) + 'px'); heroKb.range(48, innerWidth > 900 ? 84 : 67, innerWidth > 900 ? 22 : 11); $('#heroKb').className = 'kb names'; }
heroSize(); micLabel();
/* full screen, from the button at the bottom of every screen */
const FSC = { el: () => document.fullscreenElement || document.webkitFullscreenElement, can: document.fullscreenEnabled || document.webkitFullscreenEnabled, app: navigator.standalone || matchMedia('(display-mode: standalone)').matches };
function fullScreen() {
  const d = document.documentElement;
  if (FSC.el()) { (document.exitFullscreen || document.webkitExitFullscreen).call(document); return; }
  if (FSC.can) { try { const p = (d.requestFullscreen || d.webkitRequestFullscreen).call(d); if (p && p.catch) p.catch(() => {}); } catch (e) {} if (!$('#play').hidden) fold(true); return; }
  alertBox('Full screen on an iPhone', 'iPhones don\'t let a web page go full screen. Do this once and you get the same thing: in Safari, tap Share, then Add to Home Screen. Open Piano Mate from its new picture and the browser bars are gone.');
}
if (!FSC.can && FSC.app) $$('.fsRow').forEach(e => { e.hidden = true; });
$$('.fs').forEach(b => { b.onclick = fullScreen; });
for (const t of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(t, () => $$('.fs').forEach(b => { b.classList.toggle('on', !!FSC.el()); b.title = FSC.el() ? 'Leave full screen' : 'Full screen'; b.setAttribute('aria-label', b.title); }));
if ('serviceWorker' in navigator && /^http/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(() => {});
