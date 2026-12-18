import type { Candle, Parameters } from '../model/types';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api/v1${path}`, init);
  if (!response.ok) {
    throw await apiError(response);
  }
  return response.json() as Promise<T>;
}

export function loadCandles(parameters: Parameters, signal: AbortSignal) {
  validateRange(parameters);
  const query = new URLSearchParams({
    symbol: parameters.symbol.trim().toUpperCase(),
    interval: parameters.interval,
    from: new Date(parameters.from).toISOString(),
    to: new Date(parameters.to).toISOString(),
  });
  return request<Candle[]>(`/market-data/candles?${query}`, { signal });
}


export function validateRange(parameters: Parameters): void {
  const step = parameters.interval === '1h' ? 3600000 : 86400000;
  const from = Date.parse(parameters.from);
  const to = Date.parse(parameters.to);
  if (!Number.isFinite(from) || !Number.isFinite(to) || from >= to) {
    throw new Error('Укажите корректный период истории.');
  }
  const count = Math.max(0, Math.floor(Math.min(to, Date.now()) / step) - Math.ceil(from / step));
  if (count > 10000) {
    throw new Error(`Выбрано ${count} свечей. Максимум — 10 000. Сократите период или выберите интервал 1d.`);
  }
}

export async function apiError(response: Response): Promise<Error> {
  const messages: Record<number, string> = {
    400: 'Некорректные параметры запроса.',
    401: 'Сессия истекла. Войдите снова.',
    404: 'Запрошенные данные не найдены.',
    413: 'Запрос превышает допустимый размер. Сократите период истории или параметры прогноза.',
    429: 'Слишком много запросов. Повторите позже.',
  };
  return new Error(messages[response.status] ?? (response.status >= 500
    ? 'Ошибка сервера. Проверьте логи бэкенда.'
    : `Не удалось выполнить запрос (HTTP ${response.status}).`));
}

// Only completed candles after the last input candle are requested.
export async function loadActualCandles(parameters: Parameters, last: Candle,
    horizon: number, signal: AbortSignal): Promise<Candle[]> {
  const step = parameters.interval === '1h' ? 3600000 : 86400000;
  const from = Date.parse(last.opened_at) + step;
  const to = Math.min(from + horizon * step, Math.floor(Date.now() / step) * step);
  if (to <= from) return [];
  return loadCandles({ ...parameters, from: new Date(from).toISOString(),
    to: new Date(to).toISOString() }, signal);
}
