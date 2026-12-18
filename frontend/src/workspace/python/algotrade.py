import json
from _algotrade_bridge import forecast_json

class Models:
    @staticmethod
    def sma(window): return {'sma': {'window': window}}
    @staticmethod
    def momentum(window): return {'momentum': {'window': window}}
    @staticmethod
    def ema(alpha): return {'ema': {'alpha': alpha}}
    @staticmethod
    def linear_trend(window): return {'linear_trend': {'window': window}}
    @staticmethod
    def mixed(window, alpha, momentum_weight=.25, sma_weight=.25, ema_weight=.25, trend_weight=.25):
        return {'mixed': dict(window=window, alpha=alpha, momentum_weight=momentum_weight, sma_weight=sma_weight, ema_weight=ema_weight, trend_weight=trend_weight)}

models = Models()

async def _forecast(strategy, horizon):
    return json.loads(await forecast_json(json.dumps(dict(strategy, horizon=horizon), allow_nan=False)))

async def sma(window, horizon): return await _forecast({'model': models.sma(window)}, horizon)
async def momentum(window, horizon): return await _forecast({'model': models.momentum(window)}, horizon)
async def ema(alpha, horizon): return await _forecast({'model': models.ema(alpha)}, horizon)
async def linear_trend(window, horizon): return await _forecast({'model': models.linear_trend(window)}, horizon)
async def mixed(window, alpha, horizon, momentum_weight=.25, sma_weight=.25, ema_weight=.25, trend_weight=.25):
    return await _forecast({'model': models.mixed(window, alpha, momentum_weight, sma_weight, ema_weight, trend_weight)}, horizon)
async def if_else(lookback_steps, decline_threshold_percent, if_decline, otherwise, horizon):
    return await _forecast({'rule': dict(lookback_steps=lookback_steps, decline_threshold_percent=decline_threshold_percent, if_decline=if_decline, otherwise=otherwise)}, horizon)
