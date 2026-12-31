/* The app's own piano sound, from recorded notes, plus the metronome click. */
const Sound = {
  ctx: null, bufs: {}, vol: 0.9, busyUntil: 0, live: {},
  start() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      this.ctx = new AC({ latencyHint: 'interactive' }); this.out = this.ctx.createGain(); this.out.gain.value = this.vol;
      const c = this.ctx.createDynamicsCompressor(); c.threshold.value = -14; c.ratio.value = 4; this.out.connect(c); c.connect(this.ctx.destination);
      for (const [m, b64] of Object.entries(SAMPLES)) {
        const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
        this.ctx.decodeAudioData(u.buffer, b => { this.bufs[m] = b; }, () => {});
      }
    }
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
  },
  /* delay and dur in seconds */
  note(midi, delay = 0, dur = 1, vel = .8) {
    if (!this.ctx) return null; const t = this.ctx.currentTime + Math.max(0, delay), ks = Object.keys(this.bufs), g = this.ctx.createGain(); let s;
    this.busyUntil = Math.max(this.busyUntil, performance.now() + (delay + Math.min(dur, 2.5)) * 1000);
    if (ks.length) { const k = ks.reduce((a, b) => Math.abs(b - midi) < Math.abs(a - midi) ? b : a); s = this.ctx.createBufferSource(); s.buffer = this.bufs[k]; s.playbackRate.value = Math.pow(2, (midi - k) / 12); }
    else { s = this.ctx.createOscillator(); s.type = 'triangle'; s.frequency.value = midiHz(midi); vel *= .3; }
    g.gain.setValueAtTime(vel * 2.2, t); g.gain.setValueAtTime(vel * 2.2, t + dur); g.gain.exponentialRampToValueAtTime(.001, t + dur + .25);
    s.connect(g); g.connect(this.out); s.start(t); s.stop(t + dur + .3);
    const h = { stop: () => { try { const n = this.ctx.currentTime; g.gain.cancelScheduledValues(n); g.gain.setTargetAtTime(.0001, n, .06); s.stop(n + .4); } catch (e) {} } };
    this.playing = (this.playing || []).filter(x => x.end > performance.now()); this.playing.push({ end: performance.now() + (delay + dur) * 1000, h });
    return h;
  },
  hush() { (this.playing || []).forEach(x => x.h.stop()); this.playing = []; this.busyUntil = performance.now() + 200; },
  /* level: 2 first beat, 1 beat, 0 in between */
  click(level, delay = 0, out = this.out) {
    const c = this.ctx; if (!c) return; const t = c.currentTime + Math.max(0, delay), g = c.createGain(), kind = SET.click, v = SET.clickVol * [.4, .8, 1][level]; g.connect(out);
    const env = (peak, len) => { g.gain.setValueAtTime(Math.max(.002, peak * v), t); g.gain.exponentialRampToValueAtTime(.001, t + len); };
    if (kind === 'tick') {
      if (!this.hiss) { this.hiss = c.createBuffer(1, c.sampleRate * .05 | 0, c.sampleRate); const d = this.hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
      const s = c.createBufferSource(), f = c.createBiquadFilter(); s.buffer = this.hiss; f.type = 'bandpass'; f.Q.value = 1.4; f.frequency.value = [5200, 3600, 2400][level]; s.connect(f); f.connect(g); env(1.6, .035); s.start(t);
    } else {
      const o = c.createOscillator(), hz = kind === 'wood' ? [1050, 800, 1150][level] : [1180, 1180, 1760][level]; o.frequency.setValueAtTime(kind === 'wood' ? hz * 1.5 : hz, t); if (kind === 'wood') { o.type = 'triangle'; o.frequency.exponentialRampToValueAtTime(hz, t + .012); }
      env(kind === 'wood' ? .9 : .5, kind === 'wood' ? .075 : .05); o.connect(g); o.start(t); o.stop(t + .09);
    }
  },
};

/* Hands a stream's sound to fn, 512 samples at a time, in mono. */
async function tapStream(stream, fn) {
  const ctx = Sound.ctx, src = ctx.createMediaStreamSource(stream); let node;
  try {
    if (!Sound.tapReady) { const code = `registerProcessor('tap',class extends AudioWorkletProcessor{constructor(){super();this.b=new Float32Array(512);this.i=0}process(i){const c=i[0][0];if(c)for(let k=0;k<c.length;k++){this.b[this.i++]=c[k];if(this.i===512){this.port.postMessage(this.b);this.i=0}}return true}})`; await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([code], { type: 'text/javascript' }))); Sound.tapReady = true; }
    node = new AudioWorkletNode(ctx, 'tap', { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1, channelCountMode: 'explicit' }); node.port.onmessage = e => fn(e.data);
  } catch (e) { /* older browsers */
    node = ctx.createScriptProcessor(1024, 1, 1); node.onaudioprocess = ev => { const d = ev.inputBuffer.getChannelData(0); fn(d.slice(0, 512)); fn(d.slice(512)); };
  }
  const mute = ctx.createGain(); mute.gain.value = 0; src.connect(node); node.connect(mute); mute.connect(ctx.destination);
  return { stop() { try { src.disconnect(); node.disconnect(); mute.disconnect(); } catch (e) {} if (node.port) node.port.onmessage = null; node.onaudioprocess = null; } };
}

/* Microphone: hands raw sound to PianoEar and turns its answers into clock times. Nothing is recorded or sent. */
const Mic = {
  on: false, ear: null, onNote: () => {}, onLevel: () => {},
  async start(cents, tuned) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('nomic');
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 } });
    Sound.start(); const ctx = Sound.ctx; await ctx.resume();
    this.stream = stream; this.ear = new PianoEar(ctx.sampleRate, { cents, tuned }); this.ear.onTune = T => this.onTune && this.onTune(T);
    this.lag = []; this.li = 0; const sr = ctx.sampleRate;
    const feed = b => {
      const now = performance.now(); /* line the sound up with the clock, using the promptest block of the last second or so */
      this.lag[this.li++ % 90] = now - (this.ear.n + b.length) / sr * 1000; this.off = Math.min(...this.lag);
      this.ear.push(b); this.onLevel(this.ear.level);
    };
    this.ear.onNote = e => this.onNote({ midi: e.midi, cents: e.cents, time: this.off + e.t * 1000 });
    this.tap = await tapStream(stream, feed); this.on = true;
    stream.getAudioTracks()[0].onended = () => { this.stop(); this.onStop && this.onStop(); };
  },
  stop() { this.on = false; if (this.tap) this.tap.stop(); if (this.stream) this.stream.getTracks().forEach(t => t.stop()); this.ear = null; },
};

/* A digital piano plugged in by USB or Bluetooth. */
const MidiIn = {
  on: false, onNote: () => {}, onOff: () => {}, names: [],
  async start() {
    if (!navigator.requestMIDIAccess) throw new Error('nomidi');
    const a = await navigator.requestMIDIAccess();
    const hook = () => { this.names = []; a.inputs.forEach(i => { if (i.state === 'disconnected') return; this.names.push(i.name); i.onmidimessage = e => { const [s, n, v] = e.data, op = s >> 4; if (op === 9 && v) this.onNote({ midi: n, vel: v / 127, time: e.timeStamp || performance.now() }); else if (op === 8 || op === 9) this.onOff(n); }; }); this.on = this.names.length > 0; this.onChange && this.onChange(); };
    a.onstatechange = hook; hook(); return this.names;
  },
};
