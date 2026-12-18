import { useState } from 'react';
import type { Candle } from '../model/types';

interface Props {
  candles: Candle[];
  prediction: number[];
  actualCandles: Candle[];
}

export function MarketChart({ candles, prediction, actualCandles }: Props) {
  const [hover, setHover] = useState<number | null>(null);
  const [limit, setLimit] = useState(100);
  const visible = candles.slice(-limit);
  if (!visible.length) return <div className="at-empty">Нет свечей за выбранный период</div>;

  const last = visible[visible.length - 1];
  const interval = last.interval === '1h' ? 3600000 : 86400000;
  const origin = Date.parse(last.opened_at) + interval;
  const plotted = [
    ...visible.map((candle, index) => ({ candle, index })),
    ...actualCandles.map(candle => ({ candle,
      index: visible.length + (Date.parse(candle.opened_at) - origin) / interval,
    })).filter(({ index }) => Number.isInteger(index) && index >= visible.length &&
      index < visible.length + prediction.length),
  ];
  const width = 900;
  const height = 510;
  const plotWidth = 810;
  const priceHeight = 350;
  const prices = plotted.flatMap(({ candle: c }) => [c.low_price, c.high_price]).concat(prediction);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const range = max - min || 1;
  const step = plotWidth / (visible.length + prediction.length);
  const x = (index: number) => 20 + (index + 0.5) * step;
  const y = (price: number) => 20 + (max - price) / range * priceHeight;
  const maxVolume = Math.max(1, ...plotted.map(({ candle }) => candle.volume));
  const active = hover === null ? undefined : plotted.find(item => item.index === hover)?.candle;
  const line = [visible[visible.length - 1].close_price, ...prediction]
    .map((price, i) => `${x(visible.length - 1 + i)},${y(price)}`).join(' ');

  return (
    <div className="at-chart">
      <div className="at-chart-tools">
        {[30, 60, 100].map(count => (
          <button key={count} aria-pressed={limit === count} onClick={() => { setLimit(count); setHover(null); }}>
            {count} свечей
          </button>
        ))}
        <span>● Цена / факт　<span className="at-yellow">● Прогноз</span></span>
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Свечной график, объём и прогноз" onMouseLeave={() => setHover(null)}>
        {Array.from({ length: 6 }, (_, i) => {
          const price = min + range * i / 5;
          return <g key={i}><line x1="20" x2="830" y1={y(price)} y2={y(price)} stroke="#243044" /><text x="840" y={y(price) + 4}>{price.toFixed(2)}</text></g>;
        })}
        {prediction.length > 0 && <rect x={20 + visible.length * step} y="10" width={prediction.length * step} height="455" fill="#f5d547" opacity="0.045" />}
        {plotted.map(({ candle, index: i }) => {
          const color = candle.close_price >= candle.open_price ? '#29c98b' : '#f05b70';
          const bodyWidth = Math.max(1, step * 0.65);
          const volumeHeight = candle.volume / maxVolume * 75;
          return (
            <g key={`${candle.opened_at}-${i}`} onMouseEnter={() => setHover(i)}>
              <line x1={x(i)} x2={x(i)} y1={y(candle.high_price)} y2={y(candle.low_price)} stroke={color} />
              <rect x={x(i) - bodyWidth / 2} y={Math.min(y(candle.open_price), y(candle.close_price))} width={bodyWidth} height={Math.max(1, Math.abs(y(candle.open_price) - y(candle.close_price)))} fill={color} />
              <rect x={x(i) - bodyWidth / 2} y={465 - volumeHeight} width={bodyWidth} height={volumeHeight} fill={color} opacity="0.45" />
              <rect x={x(i) - step / 2} y="10" width={step} height="455" fill="transparent" />
              {i % Math.max(1, Math.ceil(visible.length / 5)) === 0 && <text x={x(i)} y="490">{candle.opened_at.slice(5, 10)}</text>}
            </g>
          );
        })}
        {prediction.length > 0 && <polyline points={line} fill="none" stroke="#f5d547" strokeWidth="2.5" pointerEvents="none" />}
        {active && hover !== null && <line x1={x(hover)} x2={x(hover)} y1="10" y2="465" stroke="#9daec2" strokeDasharray="4 4" pointerEvents="none" />}
      </svg>
      <div className="at-ohlc" aria-live="polite">
        {active ? `${active.opened_at.slice(0, 16).replace("T", " ")} · O ${active.open_price.toFixed(2)} · H ${active.high_price.toFixed(2)} · L ${active.low_price.toFixed(2)} · C ${active.close_price.toFixed(2)} · V ${active.volume.toFixed(0)}` : 'Наведите курсор на свечу для просмотра OHLCV'}
      </div>
    </div>
  );
}
