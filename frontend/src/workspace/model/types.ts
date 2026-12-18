export interface Candle {
  exchange_id: number;
  symbol: string;
  interval: string;
  opened_at: string;
  closed_at: string;
  open_price: number;
  high_price: number;
  low_price: number;
  close_price: number;
  volume: number;
}

export interface Parameters {
  symbol: string;
  interval: string;
  from: string;
  to: string;
  window: number;
  horizon: number;
}

export const initialCode = `from algotrade import sma

result = await sma(window=14, horizon=10)
print(result["formula_used"])
`;
