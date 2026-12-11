#include "forecast.h"

vector<ForecastResult> Calculate_SMA(const vector<double>& prices, const size_t window) {
  if (window == 0 || prices.size() <= window) {
    return vector<ForecastResult>{};  // íóæíî îáðàáîòàòü îøèáêó
  }

  vector<ForecastResult> sma;
  for (size_t i = window; i < prices.size(); ++i) {
    double sum = 0;
    for (size_t j = 1; j <= window; ++j) {
      sum += prices[i - j];
    }
    double forecast_price = sum / window;
    sma.push_back({
      i - 1,
      i,
      forecast_price,
      prices[i],
      forecast_price - prices[i]
      });
  }
  return sma;
}

vector<double> Forecast_SMA(const vector<double>& prices, const size_t window, const size_t forecast_steps) {
  if (window == 0 || prices.size() < window || forecast_steps == 0) {
    return vector<double>{};
  }

  for (const double price : prices) {
    if (!std::isfinite(price)) {
      return vector<double>{};
    }
  }

  vector<double> sma;
  vector<double> working_prices = prices;

  for (size_t step = 0; step < forecast_steps; ++step) {
    double sum = 0;

    for (size_t j = 1; j <= window; ++j) {
      sum += working_prices[working_prices.size() - j];
    }

    const double forecast_price = sum / static_cast<double>(window);
    sma.push_back(forecast_price);
    working_prices.push_back(forecast_price);
  }

  return sma;
}

std::optional<double> Calculate_MAE(const vector<ForecastResult>& results,
                                    size_t first_target_index) {
  double total_error = 0;
  size_t count = 0;

  for (size_t i = 0; i < results.size(); ++i) {
    if (results[i].target_index < first_target_index) {
      continue;
    }

    total_error += std::abs(results[i].difference);
    ++count;
  }

  if (count == 0) {
    return std::nullopt;
  }

  double mae = total_error / static_cast<double>(count);
  return mae;
}

vector<ForecastResult> Calculate_Momentum(const vector<double>& prices, const size_t window) {
  if (window < 2 || prices.size() <= window) {
    return vector<ForecastResult>{};  // íóæíî îáðàáîòàòü îøèáêó
  }

  vector<ForecastResult> results;

  for (size_t i = window; i < prices.size(); ++i) {
    double change = 0;
    for (size_t j = i - window + 1; j < i; ++j) {
      change += prices[j] - prices[j - 1];
    }
    results.push_back({
        i -1 ,
        i,
        prices[i - 1] + change / (window - 1),
        prices[i],
        prices[i - 1] + change / (window - 1) - prices[i]
      });
  }
  return results;
}

vector<ForecastResult> Calculate_EMA(const vector<double>& prices,
                                     const double alpha) {
  if (prices.empty() || alpha <= 0 || alpha > 1) {
    return vector<ForecastResult>{};
  }

  vector<ForecastResult> ema;
  double previous_ema = prices[0];

  for (size_t i = 1; i < prices.size(); ++i) {
    const double forecast = previous_ema;
    const double error = forecast - prices[i];

    ema.push_back({
        i - 1,       // ïîñëåäíÿÿ èçâåñòíàÿ öåíà
        i,           // öåëü ïðîãíîçà
        forecast,
        prices[i],
        error
      });

    previous_ema = alpha * prices[i] + (1 - alpha) * previous_ema;
  }
  return ema;
}

vector<ForecastResult> Calculate_linear_trend(const vector<double>& prices, const size_t window) {
  if (window < 2 || prices.size() <= window) {
    return vector<ForecastResult>{};  // íóæíî îáðàáîòàòü îøèáêó
  }

  vector<ForecastResult> linear_trend;

  for (size_t i = window; i < prices.size(); ++i) {
    double meanX = 0;
    double meanY = 0;

    for (size_t j = 1; j <= window; ++j) {
      meanY += prices[i - j];
      meanX += i - j;
    }
    meanY /= window;
    meanX /= window;

    double numerator = 0;
    double denominator = 0;

    for (size_t j = 1; j <= window; ++j) {
      const double x = static_cast<double>(i - j);
      const double y = prices[i - j];

      numerator += (x - meanX) * (y - meanY);
      denominator += (x - meanX) * (x - meanX);
    }

    const double k = numerator / denominator;
    const double b = meanY - k * meanX;
    double forecast_price = k * static_cast<double>(i) + b;
    linear_trend.push_back({
      i - 1,
      i, 
      forecast_price,
      prices[i],
      forecast_price - prices[i]
      });
  }
  return linear_trend;
}

vector<ForecastResult> Calculate_mixed(
  const vector<double>& prices,
  const size_t window,
  const double alpha,
  const vector<double>& coefficients) {

  // Ïîðÿäîê êîýôôèöèåíòîâ: Momentum, SMA, EMA, Trend.
  if (window < 2 ||
    prices.size() <= window ||
    coefficients.size() != 4 ||
    !std::isfinite(alpha) ||
    alpha <= 0 ||
    alpha > 1) {
    return vector<ForecastResult>{};
  }

  double coefficient_sum = 0;

  for (const double coefficient : coefficients) {
    if (!std::isfinite(coefficient) ||
      coefficient < 0 ||
      coefficient > 1) {
      return vector<ForecastResult>{};
    }

    coefficient_sum += coefficient;
  }

  if (std::abs(coefficient_sum - 1.0) > 1e-9) {
    return vector<ForecastResult>{};
  }

  const vector<ForecastResult> momentum_results =
    Calculate_Momentum(prices, window);

  const vector<ForecastResult> sma_predictions =
    Calculate_SMA(prices, window);

  const vector<ForecastResult> ema_predictions =
    Calculate_EMA(prices, alpha);

  const vector<ForecastResult> trend_predictions =
    Calculate_linear_trend(prices, window);

  vector<ForecastResult> mixed_results;

  for (size_t i = window; i < prices.size(); ++i) {
    const double mixed_price =
      coefficients[0] * momentum_results[i - window].predicted_price +
      coefficients[1] * sma_predictions[i - window].predicted_price +
      coefficients[2] * ema_predictions[i - 1].predicted_price +
      coefficients[3] * trend_predictions[i - window].predicted_price;

    mixed_results.push_back({
        i - 1,
        i,
        mixed_price,
        prices[i],
        mixed_price - prices[i]
      });
  }

  return mixed_results;
}
