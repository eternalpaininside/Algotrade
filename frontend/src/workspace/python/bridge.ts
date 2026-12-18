import { apiError, validateRange } from '../api/market';
import type { Parameters } from '../model/types';
import type { ForecastResult } from './protocol';

export function validateResult(value: unknown): ForecastResult {
  const result = value as ForecastResult;
  if (!result || !Array.isArray(result.predicted_prices) || !result.predicted_prices.length ||
      !result.predicted_prices.every(Number.isFinite) || typeof result.formula_used !== 'string') {
    throw new Error('result должен содержать корректный прогноз');
  }
  return result;
}

export async function callForecast(payload: string, parameters: Parameters, exchangeId: number, signal: AbortSignal) {
  validateRange(parameters);
  const input = JSON.parse(payload);
  if (!Number.isInteger(input.horizon) || input.horizon < 1 || input.horizon > 10000 ||
      Boolean(input.model) === Boolean(input.rule)) throw new Error('Некорректные параметры прогноза');
  const response = await fetch('/api/v1/forecast', {
    method: 'POST', signal, credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      exchange_id: exchangeId, symbol: parameters.symbol.trim().toUpperCase(), interval: parameters.interval,
      from: new Date(parameters.from).toISOString(), to: new Date(parameters.to).toISOString(),
      horizon: input.horizon, model: input.model, rule: input.rule,
    }),
  });
  if (!response.ok) throw await apiError(response);
  return validateResult(await response.json());
}

