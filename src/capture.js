/* Getting a song's sound in (a shared browser tab, a sound file or the microphone) and having it written out. */
const Capture = {
  on: false, onLevel: () => {},
  canShare: () => !!(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia && window.chrome),
  async start(kind) {
    Sound.start(); const md = navigator.mediaDevices, au = { echoCancellation: false, noiseSuppression: false, autoGainControl: false };
    if (!md) throw new Error('nomic');
    const stream = kind === 'tab' ? await md.getDisplayMedia({ video: true, audio: { ...au, suppressLocalAudioPlayback: false }, systemAudio: 'include', selfBrowserSurface: 'exclude' }) : await md.getUserMedia({ audio: au });
    if (!stream.getAudioTracks().length) { stream.getTracks().forEach(t => t.stop()); throw new Error('nosound'); }
    await Sound.ctx.resume(); this.rate = Sound.ctx.sampleRate; this.parts = []; this.len = 0; this.quiet = 0; this.heard = false; this.stream = stream;
    this.tap = await tapStream(new MediaStream(stream.getAudioTracks()), b => {
      let p = 0; for (const v of b) p = Math.max(p, Math.abs(v)); if (p > .008) { this.heard = true; this.quiet = 0; } else this.quiet += b.length;
      if (this.heard) { this.parts.push(b.slice()); this.len += b.length; } this.onLevel(p, this.len / this.rate);
      if ((this.heard && this.quiet > 6 * this.rate && this.len > 16 * this.rate) || this.len > 480 * this.rate) this.finish();
    });
    this.on = true; stream.getTracks().forEach(t => { t.onended = () => this.finish(); });
  },
  halt() { if (!this.on) return; this.on = false; this.tap.stop(); this.stream.getTracks().forEach(t => t.stop()); },
  finish() { if (!this.on) return; this.halt(); const x = new Float32Array(Math.max(0, this.len - this.quiet)); let i = 0; for (const p of this.parts) { if (i >= x.length) break; x.set(p.subarray(0, x.length - i), i); i += p.length; } this.parts = []; this.onDone(x, this.rate); },
  async file(f) { Sound.start(); const b = await Sound.ctx.decodeAudioData(await f.arrayBuffer()), x = new Float32Array(b.length); for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c); for (let i = 0; i < x.length; i++) x[i] += d[i] / b.numberOfChannels; } return [x, b.sampleRate]; },
};
/* Sound samples to written notes. Runs beside the page so it stays responsive. */
let Scribe = null;
async function writeOut(x, rate, onProgress) {
  const oc = new OfflineAudioContext(1, Math.ceil(x.length / rate * 22050), 22050), b = oc.createBuffer(1, x.length, rate), s = oc.createBufferSource(); b.copyToChannel(x, 0); s.buffer = b; s.connect(oc.destination); s.start();
  const y = (await oc.startRendering()).getChannelData(0); let pk = 0; for (const v of y) pk = Math.max(pk, Math.abs(v)); if (pk < .002) throw new Error('That was silent, so there is nothing to write out.'); for (let i = 0; i < y.length; i++) y[i] *= .7 / pk;
  if (!Scribe) Scribe = new Worker(URL.createObjectURL(new Blob([document.getElementById('scribe').textContent], { type: 'text/javascript' })));
  const r = await new Promise((ok, no) => { Scribe.onmessage = e => { if (e.data.p) onProgress(e.data.p); else if (e.data.err) no(new Error(e.data.err)); else ok(e.data); }; Scribe.onerror = () => no(new Error('The note finder would not start in this browser.')); Scribe.postMessage(y); });
  const n = hearNotes(r.on, r.fr, r.T); if (n.length < 4) throw new Error('I could not make out any clear notes in that. A solo piano version usually works much better.');
  const beats = findBeats(n), bars = findBars(n, beats);
  return { n: n.map(z => [z.m, +z.t.toFixed(3), +z.d.toFixed(3), +z.a.toFixed(2)]), beats: beats.map(t => +t.toFixed(3)), ...bars };
}
