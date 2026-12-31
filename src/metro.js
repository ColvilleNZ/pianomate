/* The metronome. It runs by itself, and its sound and lights are shared with the songs. */
const TEMPO = [[60, 'Largo, very slow'], [76, 'Adagio, slow'], [108, 'Andante, walking pace'], [120, 'Moderato, medium'], [156, 'Allegro, fast'], [200, 'Presto, very fast'], [999, 'Prestissimo, as fast as you can']];
/* one light for each beat, wherever there is a place for them */
function beatLights(i, count) {
  $$('.beats').forEach(el => { if (el.children.length !== count) el.innerHTML = '<i></i>'.repeat(count); [...el.children].forEach((c, k) => c.classList.toggle('on', k === i)); });
  $$('.metBtn').forEach(b => { b.classList.remove('hit'); void b.offsetWidth; if (i >= 0) b.classList.add('hit'); });
}
const Metro = {
  on: false,
  /* while the app is judging your playing by microphone, clicks would get in its ears */
  quiet: () => Mic.on && !SET.phones && (P.running || R.on),
  start() {
    Sound.start(); if (!Sound.ctx) return; if (this.on) this.stop(); this.on = true; this.n = 0; this.out = Sound.ctx.createGain(); this.out.connect(Sound.out); this.next = Sound.ctx.currentTime + .12; this.up = 0;
    this.timer = setInterval(() => this.tick(), 25); this.tick(); this.show(); if (navigator.wakeLock) navigator.wakeLock.request('screen').then(w => { this.wake = w; if (!this.on) w.release(); }).catch(() => {});
  },
  stop() { if (!this.on) return; this.on = false; clearInterval(this.timer); (this.later || []).forEach(clearTimeout); this.later = []; this.out.disconnect(); if (this.wake) { this.wake.release().catch(() => {}); this.wake = null; } beatLights(-1, 0); this.show(); },
  tick() {
    const c = Sound.ctx; if (this.next < c.currentTime - .3) this.next = c.currentTime + .05;             /* after a sleep, start fresh rather than rattle */
    while (this.next < c.currentTime + (document.hidden ? 1.4 : .14)) {
      const sub = SET.sub, per = SET.beats * sub, k = this.n % per, d = this.next - c.currentTime;
      if (!k && this.n && SET.faster) { this.up++; const [by, bars] = SET.faster.split('/').map(Number); if (this.up % bars === 0 && SET.bpm < 240) { SET.bpm = Math.min(240, SET.bpm + by); this.show(); } }
      if (!this.quiet()) Sound.click(k === 0 && SET.accent ? 2 : k % sub ? 0 : 1, d, this.out);
      if (k % sub === 0) { this.later = (this.later || []).slice(-8); this.later.push(setTimeout(() => this.on && beatLights(k / sub, SET.beats), Math.max(0, d * 1000))); }
      this.next += 60 / SET.bpm / sub; this.n++;
    }
  },
  show() { $$('.metBtn').forEach(b => { b.classList.toggle('on', this.on); b.setAttribute('aria-label', this.on ? 'Metronome, running' : 'Metronome'); }); if ($('#mBpm')) { $('#mBpm').textContent = SET.bpm; $('#mR').value = SET.bpm; $('#mSay').textContent = TEMPO.find(t => SET.bpm < t[0])[1]; $('#mGo').textContent = this.on ? 'Stop' : 'Start'; } },
};
function metroBox() {
  const play = !$('#play').hidden && P.score, sb = play ? Math.round(P.song.bpm * P.speed / clickUnit(P.song.meter)) : 0, base = play ? P.song.bpm / clickUnit(P.song.meter) : 0;
  if (play && P.running && P.mode !== 'wait') { stopPlay(); reset(); }
  if (play && !Metro.on) { SET.bpm = clamp(sb, 30, 240); SET.beats = Math.round(P.score.full / clickUnit(P.song.meter)); }
  const sel = (id, t, o, v) => `<label class="f">${t}<select id="${id}">${o.map(([a, b]) => `<option value="${a}" ${String(a) === String(v) ? 'selected' : ''}>${b}</option>`).join('')}</select></label>`, chk = (k, t) => `<label class="c"><input type="checkbox" data-k="${k}" ${SET[k] ? 'checked' : ''}>${t}</label>`;
  box(`<div class="mTop"><h2>Metronome</h2><button class="ghost" data-a="done">Close</button></div><div class="beats"></div>
    <div class="mNum"><button class="ghost" data-a="-1" aria-label="One slower">−</button><div><b id="mBpm"></b><span>beats a minute</span></div><button class="ghost" data-a="1" aria-label="One faster">+</button></div>
    <input id="mR" type="range" min="30" max="240" aria-label="Beats a minute"><p id="mSay"></p>
    <div class="acts" style="margin-top:12px"><button class="big" id="mGo" data-a="go"></button><button class="ghost" data-a="tap">Tap the beat</button>${play ? `<button class="ghost" data-a="song">Play ${esc(P.song.title)} at this speed</button>` : ''}</div>
    <div class="mGrid">${sel('mBeats', 'Beats in a bar', [1, 2, 3, 4, 5, 6, 7, 8, 9, 12].map(n => [n, n]), SET.beats)}${sel('mSub', 'Clicks in each beat', [[1, '1, just the beat'], [2, '2, one and two and'], [3, '3, triplets'], [4, '4, quick ones']], SET.sub)}${sel('mSnd', 'Sound', [['beep', 'Beep'], ['wood', 'Wood block'], ['tick', 'Soft tick']], SET.click)}${sel('mUp', 'Get faster as I go', [['', 'No, stay the same'], ['2/4', '2 faster every 4 bars'], ['5/4', '5 faster every 4 bars'], ['5/8', '5 faster every 8 bars']], SET.faster)}<label class="f">Loudness<input id="mVol" type="range" min="0.1" max="1" step="0.05" value="${SET.clickVol}"></label>${sel('mCount', 'Count in before a song', [[1, '1 bar'], [2, '2 bars']], SET.count)}</div>
    ${chk('accent', 'Make the first beat stand out')}${chk('metro', 'Click along with songs')}${chk('flash', 'Show the beat as lights')}
    <p class="hint">Close this and it keeps going, so you can use it with Step by step or your own playing. While the app is listening by microphone you only see the beat, as the clicks would confuse it. With headphones on, tick "I'm wearing headphones" in Options and you will hear it too.</p>`, e => {
    const b = e.target.closest('button'); if (!b) return; const a = b.dataset.a; if (a === 'done') $('#dlg').close(); else if (a === 'go') Metro.on ? Metro.stop() : Metro.start(); else if (a === 'tap') tap(); else if (a === 'song') { P.speed = clamp(SET.bpm / base, .3, 1.3); $('#speed').value = Math.round(P.speed * 100); showSpeed(); keep({ speed: P.speed }); Metro.stop(); $('#dlg').close(); say(`The song is set to ${Math.round(base * P.speed)} beats a minute.`); } else { SET.bpm = clamp(SET.bpm + +a, 30, 240); Metro.show(); } save(); });
  let T = []; const tap = () => { const n = performance.now(); if (T.length && n - T[T.length - 1] > 2200) T = []; T.push(n); T = T.slice(-6); if (T.length > 1) { SET.bpm = clamp(Math.round(60000 * (T.length - 1) / (n - T[0])), 30, 240); Metro.show(); } else $('#mSay').textContent = 'Keep tapping'; };
  const on = (id, k, f) => { $(id).onchange = e => { SET[k] = f(e.target.value); save(); Metro.n = 0; if (!Metro.on && (k === 'click')) { Sound.start(); Sound.click(2); Sound.click(1, .35); } if (k === 'beats' && !Metro.on) beatLights(-1, SET.beats); }; };
  on('#mBeats', 'beats', Number); on('#mSub', 'sub', Number); on('#mSnd', 'click', String); on('#mUp', 'faster', String); on('#mCount', 'count', Number);
  $('#mR').oninput = e => { SET.bpm = +e.target.value; Metro.show(); }; $('#mR').onchange = save; $('#mVol').oninput = e => { SET.clickVol = +e.target.value; }; $('#mVol').onchange = () => { save(); if (!Metro.on) { Sound.start(); Sound.click(1); } };
  $('#dlg').querySelectorAll('[data-k]').forEach(c => { c.onchange = () => { SET[c.dataset.k] = c.checked; save(); if (P.score) options(); fold(); }; });
  Metro.show(); if (!Metro.on) beatLights(-1, SET.beats);
}
