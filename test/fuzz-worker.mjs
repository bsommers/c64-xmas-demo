// Renders one-layer demos inside a worker thread, so the parent can kill a render that hangs.
import { parentPort, workerData } from 'node:worker_threads';
import { Screen } from '../engine/core.js';
import { Demo } from '../engine/demo.js';
const s = new Screen();
for (const spec of workerData.specs) {
  try { const d = new Demo(spec); for (const f of [0, 7, 60]) d.render(s, f); parentPort.postMessage({ done: 1 }); }
  catch (e) { parentPort.postMessage({ error: `${JSON.stringify(spec.scenes[0].layers[0])}: ${String(e.message || e).split('\n')[0]}` }); }
}
parentPort.postMessage({ end: true });
