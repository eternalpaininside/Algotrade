import type { Candle } from './types';

export function demoCandles(): Candle[] {
  return Array.from({ length: 100 }, (_, index) => {
    const open = 180 + index * 0.045 + Math.sin(index * 0.21) * 2.8;
    const close = open + Math.sin(index * 2.3) * 1.4;
    const date = new Date(Date.UTC(2026, 0, index + 1));
    return {
      exchange_id: 0,
      symbol: 'DEMO',
      interval: '1d',
      opened_at: date.toISOString(),
      closed_at: new Date(date.getTime() + 86400000).toISOString(),
      open_price: open,
      close_price: close,
      high_price: Math.max(open, close) + 0.7,
      low_price: Math.min(open, close) - 0.7,
      volume: 1000 + (1 + Math.sin(index * 1.7)) * 900,
    };
  });
}
