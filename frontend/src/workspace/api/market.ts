import type { Candle, Parameters } from '../model/types';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api/v1${path}`, init);
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${await response.text()}`);
  }
  return response.json() as Promise<T>;
}

export function loadCandles(parameters: Parameters, signal: AbortSignal) {
  const query = new URLSearchParams({
    symbol: parameters.symbol.trim().toUpperCase(),
    interval: parameters.interval,
    from: new Date(parameters.from).toISOString(),
    to: new Date(parameters.to).toISOString(),
  });
  return request<Candle[]>(`/market-data/candles?${query}`, { signal });
}

