import type { Parameters } from '../model/types';
import { callForecast, validateResult } from './bridge';
import type { ForecastResult, HostMessage, WorkerMessage } from './protocol';

export function runPython(code: string, parameters: Parameters, exchangeId: number,
  signal: AbortSignal, log: (text: string) => void): Promise<ForecastResult | null> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) { reject(new Error('Запрос отменён')); return; }
    const worker = new Worker(new URL('./python.worker.ts', import.meta.url), { type: 'module' });
    const requests = new AbortController();
    let finished = false;
    const send = (message: HostMessage) => { if (!finished) worker.postMessage(message); };
    function cleanup() {
      finished = true;
      clearTimeout(timer);
      signal.removeEventListener('abort', abort);
      requests.abort();
      worker.terminate();
    }
    function fail(error: unknown) { if (!finished) { cleanup(); reject(error); } }
    function abort() { fail(new Error('Запрос отменён')); }
    const timer = setTimeout(() => fail(new Error('Превышено время выполнения Python (120 с)')), 120000);
    signal.addEventListener('abort', abort, { once: true });
    worker.onerror = event => fail(new Error(event.message || 'Ошибка Python Worker'));
    worker.onmessage = async ({ data }: MessageEvent<WorkerMessage>) => {
      if (finished) return;
      if (data.type === 'log') { log(data.text); return; }
      if (data.type === 'error') { fail(new Error(data.error)); return; }
      if (data.type === 'done') {
        try { const result = data.result === null ? null : validateResult(data.result); cleanup(); resolve(result); }
        catch (error) { fail(error); }
        return;
      }
      if (data.type === 'forecast') {
        try {
          const result = await callForecast(data.payload, parameters, exchangeId, requests.signal);
          send({ type: 'reply', id: data.id, json: JSON.stringify(result) });
        } catch (error) { send({ type: 'reply', id: data.id, error: String(error) }); }
      }
    };
    send({ type: 'run', code });
  });
}
