const candles = Array.from({ length: 42 }, (_, i) => {
  const v = 50 + Math.sin(i * 0.45) * 13 + Math.cos(i * 0.17) * 13 + i * 0.42;
  const open = v + Math.sin(i * 1.8) * 6;
  const close = v + Math.cos(i * 1.3) * 7;
  const up = close >= open;
  const y1 = 118 - Math.max(open, close);
  const y2 = 118 - Math.min(open, close);
  const x = 20 + i * 16.8;
  return `<line x1="${x}" x2="${x}" y1="${y1 - 8}" y2="${y2 + 8}" stroke="${up ? '#34d399' : '#f16871'}" stroke-width="1.5" opacity=".8"/><rect x="${x - 3.6}" y="${y1}" width="7.2" height="${Math.max(3, y2 - y1)}" rx="1" fill="${up ? '#35d5a1' : '#ef6975'}"/>`;
}).join('');

export const chart = `<svg class="market-chart" viewBox="0 0 735 188" role="img" aria-label="Декоративный график котировок">
  <defs><linearGradient id="chartShade" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#0c95ff" stop-opacity=".19"/><stop offset="1" stop-color="#0c95ff" stop-opacity="0"/></linearGradient></defs>
  ${[28,70,112,154].map(y => `<line x1="0" y1="${y}" x2="735" y2="${y}" stroke="#283747" stroke-opacity=".55" stroke-dasharray="3 7"/>`).join('')}
  <g transform="translate(0 28)">${candles}</g>
  <path d="M0 140 C70 129 90 106 140 119 S228 63 282 91 S352 133 401 116 S475 77 512 93 S610 53 660 56 S711 39 735 21" stroke="#2c95ff" stroke-width="2.5" fill="none" stroke-opacity=".7"/>
</svg>`;

