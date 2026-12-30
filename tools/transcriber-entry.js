// Runs inside a web worker. Turns 22050 Hz mono sound into "how likely is each piano key" for each moment.
import * as tf from '@tensorflow/tfjs-core';
import { loadGraphModel } from '@tensorflow/tfjs-converter/dist/executor/graph_model';
import { setWasmPaths } from '@tensorflow/tfjs-backend-wasm';
import '@tensorflow/tfjs-backend-wasm';
import model from './node_modules/@spotify/basic-pitch/model/model.json';
import weights from './node_modules/@spotify/basic-pitch/model/group1-shard1of1.bin';
import simd from './node_modules/@tensorflow/tfjs-backend-wasm/dist/tfjs-backend-wasm-simd.wasm';
import plain from './node_modules/@tensorflow/tfjs-backend-wasm/dist/tfjs-backend-wasm.wasm';
const url = b => URL.createObjectURL(new Blob([b], { type: 'application/wasm' }));
const N = 43844, HOP = 36164, LEAD = 3840, EDGE = 15;
let ready;
async function boot() {
  tf.env().set('WASM_HAS_MULTITHREAD_SUPPORT', false);
  setWasmPaths({ 'tfjs-backend-wasm.wasm': url(plain), 'tfjs-backend-wasm-simd.wasm': url(simd), 'tfjs-backend-wasm-threaded-simd.wasm': url(simd) });
  await tf.setBackend('wasm'); await tf.ready();
  return loadGraphModel({ load: async () => ({ modelTopology: model.modelTopology, weightSpecs: model.weightsManifest.flatMap(w => w.weights), weightData: weights.buffer.slice(weights.byteOffset, weights.byteOffset + weights.byteLength), format: model.format, generatedBy: model.generatedBy, convertedBy: model.convertedBy }) });
}
self.onmessage = async e => {
  try {
    const net = await (ready = ready || boot()), x = e.data, n = Math.ceil((x.length + LEAD) / HOP), T = Math.floor(x.length / 256), on = new Float32Array(T * 88), fr = new Float32Array(T * 88);
    let next = 0; const w = new Float32Array(N);
    for (let i = 0; i < n && next < T; i++) {
      for (let k = 0; k < N; k++) w[k] = x[i * HOP - LEAD + k] || 0;
      const t = tf.tensor(w, [1, N, 1]), [f, o] = net.execute(t, ['Identity_1', 'Identity_2']), F = f.dataSync(), O = o.dataSync(), rows = F.length / 88;
      t.dispose(); f.dispose(); o.dispose();
      /* row r of this window starts at sample i*HOP - LEAD + 256r; the edges are less sure, so skip them */
      for (let r = 0; r < rows; r++) { const g = Math.round((i * HOP - LEAD) / 256 + r); if (g !== next || (r < EDGE && i) || (r >= rows - EDGE && i < n - 1) || g >= T) continue; on.set(O.subarray(r * 88, r * 88 + 88), g * 88); fr.set(F.subarray(r * 88, r * 88 + 88), g * 88); next++; }
      self.postMessage({ p: (i + 1) / n });
    }
    self.postMessage({ on, fr, T }, [on.buffer, fr.buffer]);
  } catch (err) { self.postMessage({ err: String(err && err.message || err) }); }
};
