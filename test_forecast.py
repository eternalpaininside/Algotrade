#!/usr/bin/env python3
import argparse
import json
import math
import os
import sys
import urllib.request
import urllib.error
import urllib.parse
from datetime import datetime


def main():
    p = argparse.ArgumentParser(description='Algotrade forecast integration tests')
    p.add_argument('--url', default='http://localhost:8080/api/v1')
    p.add_argument('--exchange-id', type=int, default=1)
    p.add_argument('--symbol', default='BTCUSDT')
    p.add_argument('--interval', default='1h')
    p.add_argument('--from', dest='start', required=True)
    p.add_argument('--to', dest='end', required=True)
    p.add_argument('--window', type=int, default=5)
    p.add_argument('--horizon', type=int, default=5)
    args = p.parse_args()
    base = args.url.rstrip('/')
    headers = {'Content-Type': 'application/json'}
    if os.getenv('ALGOTRADE_COOKIE'):
        headers['Cookie'] = os.environ['ALGOTRADE_COOKIE']
    if os.getenv('ALGOTRADE_TOKEN'):
        headers['Authorization'] = 'Bearer ' + os.environ['ALGOTRADE_TOKEN']

    def request(path, body=None):
        data = None if body is None else json.dumps(body).encode()
        req = urllib.request.Request(base + path, data=data, headers=headers)
        try:
            with urllib.request.urlopen(req, timeout=30) as res:
                return res.status, json.load(res)
        except urllib.error.HTTPError as err:
            raw = err.read().decode(errors='replace')
            try:
                raw = json.loads(raw)
            except ValueError:
                pass
            return err.code, raw

    common = dict(exchange_id=args.exchange_id, symbol=args.symbol,
                  interval=args.interval, **{'from': args.start, 'to': args.end})
    query = urllib.parse.urlencode({k: v for k, v in common.items() if k != 'exchange_id'})
    try:
        status, candles = request('/market-data/candles?' + query)
        if status != 200 or not isinstance(candles, list):
            raise ValueError(f'candles: HTTP {status}: {candles}')
        candles = sorted(candles, key=lambda c: datetime.fromisoformat(c['opened_at'].replace('Z', '+00:00')))
        if any(c['exchange_id'] != args.exchange_id for c in candles):
            raise ValueError('Candle exchange does not match --exchange-id')
        prices = [float(c['close_price']) for c in candles]
        if args.window < 2 or args.horizon < 1 or len(prices) <= args.window:
            raise ValueError('Need window >= 2, horizon >= 1 and more candles than window')
        if not all(math.isfinite(x) for x in prices) or prices[-1-args.window] <= 0:
            raise ValueError('Invalid reference prices')
    except Exception as err:
        print(f'PRECHECK FAILED: {err}', file=sys.stderr)
        return 2

    w, h, a = args.window, args.horizon, 0.3
    print(f'Loaded {len(prices)} candles; window={w}, horizon={h}')
    working = prices.copy()
    sma = []
    for _ in range(h):
        sma.append(sum(working[-w:]) / w)
        working.append(sma[-1])
    working = prices.copy()
    momentum = []
    for _ in range(h):
        momentum.append(working[-1] + (working[-1] - working[-w]) / (w-1))
        working.append(momentum[-1])
    ema = prices[0]
    for price in prices[1:]:
        ema = a * price + (1-a) * ema
    ema = [ema] * h
    ys = prices[-w:]
    mx, my = (w-1)/2, sum(ys)/w
    slope = sum((i-mx)*(y-my) for i,y in enumerate(ys)) / sum((i-mx)**2 for i in range(w))
    trend = [my + slope*(w+i-mx) for i in range(h)]
    mixed = [sum(values)/4 for values in zip(momentum,sma,ema,trend)]
    models = {
        'SMA': ({'sma': {'window': w}}, sma),
        'EMA': ({'ema': {'alpha': a}}, ema),
        'MOMENTUM': ({'momentum': {'window': w}}, momentum),
        'LINEAR_TREND': ({'linear_trend': {'window': w}}, trend),
        'MIXED': ({'mixed': {'window': w, 'alpha': a, 'momentum_weight': .25,
                             'sma_weight': .25, 'ema_weight': .25, 'trend_weight': .25}}, mixed),
    }
    passed = failed = skipped = 0

    def check(name, fields, expected=None, formula=None, decision=None):
        nonlocal passed, failed
        try:
            status, body = request('/forecast', {**common, 'horizon': h, **fields})
            if expected is None:
                if status != 400:
                    raise ValueError(f'expected HTTP 400, got {status}: {body}')
            else:
                if status != 200:
                    raise ValueError(f'HTTP {status}: {body}')
                actual = body['predicted_prices']
                if len(actual) != h or not all(isinstance(x, (int,float)) and math.isclose(x,y,rel_tol=1e-8,abs_tol=1e-8) for x,y in zip(actual,expected)):
                    raise ValueError(f'expected {expected}, got {actual}')
                if body.get('formula_used') != 'FORECAST_FORMULA_' + formula:
                    raise ValueError(f'wrong formula: {body}')
                if decision is not None:
                    d = body['rule_decision']
                    if d['condition_met'] is not decision or not math.isclose(d['change_percent'], change, rel_tol=1e-8, abs_tol=1e-8):
                        raise ValueError(f'wrong decision: {d}')
                elif body.get('rule_decision') is not None:
                    raise ValueError('unexpected rule_decision')
            print('PASS', name)
            passed += 1
        except Exception as err:
            print('FAIL', name, '-', err)
            failed += 1

    for name, (model, expected) in models.items():
        check(name, {'model': model}, expected, name)
    check('Legacy SMA', {'window': w}, sma, 'SMA')
    change = (prices[-1]-prices[-1-w])/prices[-1-w]*100
    rule = {'lookback_steps': w, 'if_decline': models['EMA'][0], 'otherwise': models['SMA'][0]}
    check('IfElse false', {'rule': {**rule, 'decline_threshold_percent': abs(change)+1}}, sma, 'SMA', False)
    if change <= 0:
        check('IfElse true', {'rule': {**rule, 'decline_threshold_percent': 0}}, ema, 'EMA', True)
    else:
        print('SKIP IfElse true - select a period with declining prices over the last window')
        skipped += 1
    for name, fields in [
        ('Missing model', {}), ('Two models', {'model': {**models['SMA'][0], **models['EMA'][0]}}),
        ('Model and rule', {'model': models['SMA'][0], 'rule': {**rule, 'decline_threshold_percent': 0}}),
        ('Legacy and model', {'window': w, 'model': models['SMA'][0]}),
        ('Missing else', {'rule': {'lookback_steps': w, 'if_decline': models['EMA'][0]}}),
        ('Zero horizon', {'horizon': 0, 'window': w}),
        ('Invalid alpha', {'model': {'ema': {'alpha': 2}}}),
        ('Zero window', {'window': 0}), ('Oversized window', {'window': len(prices)+1}),
        ('Invalid weights', {'model': {'mixed': {**models['MIXED'][0]['mixed'], 'sma_weight': .9}}}),
        ('Invalid lookback', {'rule': {**rule, 'lookback_steps': 0, 'decline_threshold_percent': 0}}),
        ('Unknown field', {'window': w, 'unexpected': True}),
    ]:
        check(name, fields)
    print(f'\nPassed: {passed}; failed: {failed}; skipped: {skipped}')
    return 1 if failed else 0


if __name__ == '__main__':
    sys.exit(main())
