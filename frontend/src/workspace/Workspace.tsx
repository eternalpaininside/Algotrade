import { useEffect, useRef, useState } from 'react';
import type { User } from '../users-api';
import { loadCandles, loadActualCandles, validateRange } from './api/market';
import { MarketChart } from './components/MarketChart';
import { demoCandles } from './model/demo';
import { initialCode, type Candle, type Parameters } from './model/types';
import { runPython } from './python/runtime';
import { calculateMetrics } from './model/metrics';
import './workspace.css';

interface Props {
  user: User;
  onSignOut: () => void;
  leaving: boolean;
  error: string;
}

const today = new Date();
const monthAgo = new Date(today.getTime() - 30 * 86400000);
const defaults: Parameters = {
  symbol: 'BTCUSDT', interval: '1d',
  from: monthAgo.toISOString().slice(0, 10),
  to: today.toISOString().slice(0, 10),
  window: 14, horizon: 10,
};

function errorMessage(failure: unknown): string {
  return failure instanceof Error ? failure.message : String(failure);
}

export function Workspace({ user, onSignOut, leaving, error }: Props) {
  const [parameters, setParameters] = useState(defaults);
  const [candles, setCandles] = useState<Candle[]>(demoCandles);
  const [actualCandles, setActualCandles] = useState<Candle[]>([]);
  const [prediction, setPrediction] = useState<number[]>([]);
  const [demo, setDemo] = useState(true);
  const [code, setCode] = useState(initialCode);
  const [tab, setTab] = useState<'code' | 'parameters' | 'logs'>('code');
  const [logs, setLogs] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('Демонстрационные данные. Загрузите историю для реального прогноза.');
  const [elapsed, setElapsed] = useState<number | null>(null);
  const controller = useRef<AbortController | null>(null);
  const loaded = useRef<Parameters | null>(null);
  useEffect(() => () => controller.current?.abort(), []);

  function update<K extends keyof Parameters>(key: K, value: Parameters[K]) {
    setParameters(previous => ({ ...previous, [key]: value }));
  }

  async function run(action: 'load' | 'forecast') {
    if (controller.current) return;
    if (!parameters.symbol.trim() || !(parameters.from < parameters.to) ||
        !['1h', '1d'].includes(parameters.interval)) {
      setMessage('Проверьте символ, даты и интервал.');
      return;
    }
    const request = new AbortController();
    controller.current = request;
    setBusy(true);
    setPrediction([]);
    setActualCandles([]);
    setElapsed(null);
    const start = performance.now();
    try {
      validateRange(parameters);
      let history = candles;
      let comparisonWarning = '';
      let hasForecast = false;
      if (action === 'load' || demo || JSON.stringify(loaded.current) !== JSON.stringify(parameters)) {
        history = (await loadCandles(parameters, request.signal))
          .sort((a, b) => Date.parse(a.opened_at) - Date.parse(b.opened_at));
        setCandles(history);
        setDemo(false);
        loaded.current = { ...parameters };
      }
      if (!history.length) throw new Error('Сервер не вернул исторические свечи.');
      if (action === 'forecast') {
        const result = await runPython(code, parameters, history[0].exchange_id, request.signal,
          text => setLogs(previous => [...previous.slice(-499), text]));
        if (result !== null) {
        hasForecast = true;
        setPrediction(result.predicted_prices);
        try {
          const actual = await loadActualCandles(parameters, history[history.length - 1],
            result.predicted_prices.length, request.signal);
          setActualCandles(actual.filter(c => c.exchange_id === history[0].exchange_id));
        } catch (failure) {
          if (request.signal.aborted) throw failure;
          comparisonWarning = ' Фактические свечи не загружены: ' + errorMessage(failure);
        }
        setLogs(previous => [...previous, result.formula_used,
          ...(result.rule_decision ? [JSON.stringify(result.rule_decision)] : [])]);
        }
      }
      setMessage(action === 'load' ? 'История загружена' : hasForecast ? 'Python-прогноз получен от сервера' + comparisonWarning : 'Python выполнен успешно. Прогноз не задан — смотрите логи.');
      setLogs(previous => [...previous, `${new Date().toLocaleTimeString()} — ${action}: OK`]);
      setElapsed(performance.now() - start);
    } catch (failure) {
      const detail = request.signal.aborted ? 'Запрос отменён' : errorMessage(failure);
      setMessage(detail);
      setLogs(previous => [...previous, detail]);
    } finally {
      controller.current = null;
      setBusy(false);
    }
  }

  const last = candles.at(-1);
  const first = candles[0];
  const change = first && last && first.close_price !== 0
    ? (last.close_price / first.close_price - 1) * 100 : null;

  const actualByTime = new Map(
    actualCandles.map(candle => [
        Date.parse(candle.opened_at),
        candle.close_price,
    ])
  );

  const step = last?.interval === '1h'
    ? 3600000
    : 86400000;

  const actualPrices = last
    ? prediction.map((_, index) =>
      actualByTime.get(
        Date.parse(last.opened_at) + (index + 1) * step
      ) ?? NaN
    )
    : [];

  const metrics = calculateMetrics(prediction, actualPrices);

  return (
    <div className="at-workspace">
      <header className="at-header">
        <strong><span>◈</span> Algotrade</strong>
        <span className="at-muted">Рабочее пространство / Стратегии</span>
        <div className="at-account">{user.name}<button onClick={onSignOut} disabled={leaving}>Выйти</button></div>
      </header>
      {error && <p role="alert" className="at-notice">{error}</p>}
      <div className="at-layout">
        <section className="at-panel at-market">
          <div className="at-market-heading">
            <div><small>{demo ? 'ДЕМО · СИНТЕТИЧЕСКИЕ ДАННЫЕ' : 'ИСТОРИЧЕСКИЕ ДАННЫЕ'}</small><h1>{last?.symbol ?? parameters.symbol}</h1></div>
            <strong className="at-price">{last?.close_price.toFixed(2) ?? '—'}</strong>
            <span className={change !== null && change < 0 ? 'at-negative' : 'at-positive'}>{change === null ? '—' : `${change.toFixed(2)}%`}</span>
          </div>
          <MarketChart candles={candles} prediction={prediction} actualCandles={actualCandles} />
          <div className="at-stats">
            <div><small>Свечей</small><strong>{candles.length}</strong></div>
            <div><small>Прогнозных точек</small><strong>{prediction.length}</strong></div>
            <div><small>Последний прогноз</small><strong>{prediction.at(-1)?.toFixed(2) ?? '—'}</strong></div>
          </div>
        </section>
        <aside className="at-panel at-sidebar">
          <div className="at-tabs" aria-label="Раздел редактора">
            {(['code', 'parameters', 'logs'] as const).map(item => (
              <button key={item} aria-pressed={tab === item} onClick={() => setTab(item)}>{({ code: 'Алгоритм', parameters: 'Параметры', logs: 'Логи' })[item]}</button>
            ))}
          </div>
          {tab === 'code' && <div className="at-editor"><label htmlFor="at-code">Python · алгоритм</label><textarea id="at-code" spellCheck={false} disabled={busy} value={code} onChange={event => setCode(event.target.value)} /><small>Для отображения прогноза сохраните его в result. Обычный Python-код может выполняться без result.</small></div>}
          {tab === 'parameters' && <div className="at-fields">
            <label>Тикер<input disabled={busy} value={parameters.symbol} onChange={e => update('symbol', e.target.value)} /></label>
            <label>Интервал<select disabled={busy} value={parameters.interval} onChange={e => update('interval', e.target.value)}><option>1d</option><option>1h</option></select></label>
            <label>Начало (UTC)<input disabled={busy} type="date" value={parameters.from} onChange={e => update('from', e.target.value)} /></label>
            <label>Конец (UTC)<input disabled={busy} type="date" value={parameters.to} onChange={e => update('to', e.target.value)} /></label>
          </div>}
          {tab === 'logs' && <pre className="at-logs">{logs.join('\n') || 'Запросов пока нет'}</pre>}
          <div className="at-actions">
            <button disabled={busy} onClick={() => void run('load')}>Загрузить историю</button>
            <button className="at-primary" disabled={busy} onClick={() => void run('forecast')}>Запустить Python ▶</button>
            {busy && <button onClick={() => controller.current?.abort()}>Отменить</button>}
          </div>
	      <section className="at-result">
			<h2>Результаты</h2>

			<p role="status">
				{busy ? 'Выполняется запрос…' : message}
			</p>

			<dl>
				<dt>Время запроса</dt>
				<dd>
					{elapsed === null
						? '—'
						: `${elapsed.toFixed(0)} мс`}
				</dd>

				<dt>MAE</dt>
				<dd>
					{metrics?.mae.toFixed(2) ?? '—'}
				</dd>

				<dt>MAPE</dt>
				<dd>
					{metrics?.mape != null
						? `${metrics.mape.toFixed(2)}%`
						: '—'}
				</dd>

				<dt>Сравнено точек</dt>
				<dd>
					{metrics
						? `${metrics.comparedPoints} / ${prediction.length}`
						: '—'}
				</dd>
			</dl>
		  </section>
        </aside>
      </div>
    </div>
  );
}
