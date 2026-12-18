export type ForecastResult = {
  predicted_prices: number[];
  formula_used: string;
  rule_decision?: { condition_met: boolean; change_percent: number };
};
export type WorkerMessage =
  | { type: 'forecast'; id: number; payload: string }
  | { type: 'log'; text: string }
  | { type: 'done'; result: ForecastResult | null }
  | { type: 'error'; error: string };
export type HostMessage =
  | { type: 'run'; code: string }
  | { type: 'reply'; id: number; json?: string; error?: string };
