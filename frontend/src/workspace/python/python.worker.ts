import source from './algotrade.py?raw';
import type { HostMessage, WorkerMessage } from './protocol';

// A fresh worker is created for each execution. No Python state leaks between runs.
const scope = self as unknown as {
  postMessage(message: WorkerMessage): void;
  onmessage: ((event: MessageEvent<HostMessage>) => void) | null;
};
const send = (message: WorkerMessage) => scope.postMessage(message);
const pending = new Map<number, { resolve: (value: string) => void; reject: (error: Error) => void }>();
let nextId = 0;
function forecast_json(payload: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const id = ++nextId;
    pending.set(id, { resolve, reject });
    send({ type: 'forecast', id, payload });
  });
}

async function run(code: string) {
  try {
    send({ type: 'log', text: 'Загрузка Python…' });
    // Pin both loader and runtime to the same release.
    const indexURL = 'https://cdn.jsdelivr.net/pyodide/v0.27.7/full/';
    const url = `${indexURL}pyodide.mjs`;
    const { loadPyodide } = await import(/* @vite-ignore */ url);
    const python = await loadPyodide({ indexURL,
      stdout: (text: string) => send({ type: 'log', text }),
      stderr: (text: string) => send({ type: 'log', text }),
    });
    python.registerJsModule('_algotrade_bridge', { forecast_json });
    python.FS.writeFile('/home/pyodide/algotrade.py', source);
    await python.runPythonAsync('import sys\nsys.path.insert(0, "/home/pyodide")');
    const value = await python.runPythonAsync(code);
    value?.destroy?.();
    const json = python.runPython('import json\njson.dumps(result, allow_nan=False)');
    send({ type: 'done', result: JSON.parse(json) });
  } catch (error) {
    send({ type: 'error', error: String(error) });
  }
}
scope.onmessage = ({ data }) => {
  if (data.type === 'run') { void run(data.code); return; }
  const request = pending.get(data.id);
  if (!request) return;
  pending.delete(data.id);
  if (data.error !== undefined) request.reject(new Error(data.error));
  else request.resolve(data.json ?? 'null');
};
