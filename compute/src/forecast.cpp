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

vector<double> Forecast_Momentum(const vector<double>& prices, const size_t window,
                                 const size_t forecast_steps) {
  if (window < 2 || prices.size() < window || forecast_steps == 0) return {};
  for (const double price : prices) if (!std::isfinite(price)) return {};

  vector<double> predictions;
  vector<double> working_prices = prices;
  for (size_t step = 0; step < forecast_steps; ++step) {
    double change = 0;
    const size_t end_index = working_prices.size() - 1;
    const size_t first_change_index = working_prices.size() - window + 1;
    for (size_t j = first_change_index; j <= end_index; ++j) {
      change += working_prices[j] - working_prices[j - 1];
    }
    const double forecast_price = working_prices.back() +
      change / static_cast<double>(window - 1);
    if (!std::isfinite(forecast_price)) return {};
    predictions.push_back(forecast_price);
    working_prices.push_back(forecast_price);
  }
  return predictions;
}

vector<double> Forecast_EMA(const vector<double>& prices, const double alpha,
                            const size_t forecast_steps) {
  if (prices.empty() || !std::isfinite(alpha) || alpha <= 0 || alpha > 1 ||
      forecast_steps == 0) return {};
  for (const double price : prices) if (!std::isfinite(price)) return {};

  double current_ema = prices[0];
  for (size_t i = 1; i < prices.size(); ++i) {
    current_ema = alpha * prices[i] + (1 - alpha) * current_ema;
  }
  if (!std::isfinite(current_ema)) return {};
  return vector<double>(forecast_steps, current_ema);
}

vector<double> Forecast_linear_trend(const vector<double>& prices, const size_t window,
                                     const size_t forecast_steps) {
  if (window < 2 || prices.size() < window || forecast_steps == 0) return {};
  for (const double price : prices) if (!std::isfinite(price)) return {};

  const size_t first_index = prices.size() - window;
  double mean_x = 0;
  double mean_y = 0;
  for (size_t j = 0; j < window; ++j) {
    mean_x += static_cast<double>(j);
    mean_y += prices[first_index + j];
  }
  mean_x /= static_cast<double>(window);
  mean_y /= static_cast<double>(window);

  double numerator = 0;
  double denominator = 0;
  for (size_t j = 0; j < window; ++j) {
    const double x = static_cast<double>(j);
    const double y = prices[first_index + j];
    numerator += (x - mean_x) * (y - mean_y);
    denominator += (x - mean_x) * (x - mean_x);
  }
  const double k = numerator / denominator;
  const double b = mean_y - k * mean_x;

  vector<double> predictions;
  for (size_t step = 0; step < forecast_steps; ++step) {
    const double x = static_cast<double>(window + step);
    const double forecast_price = k * x + b;
    if (!std::isfinite(forecast_price)) return {};
    predictions.push_back(forecast_price);
  }
  return predictions;
}

vector<double> Forecast_Mixed(const vector<double>& prices, const size_t window,
                              const double alpha, const vector<double>& coefficients,
                              const size_t forecast_steps) {
  if (window < 2 || prices.size() < window || forecast_steps == 0 ||
      !std::isfinite(alpha) || alpha <= 0 || alpha > 1 || coefficients.size() != 4) return {};
  double coefficient_sum = 0;
  for (const double coefficient : coefficients) {
    if (!std::isfinite(coefficient) || coefficient < 0 || coefficient > 1) return {};
    coefficient_sum += coefficient;
  }
  if (std::abs(coefficient_sum - 1.0) > 1e-9) return {};

  const vector<double> momentum = Forecast_Momentum(prices, window, forecast_steps);
  const vector<double> sma = Forecast_SMA(prices, window, forecast_steps);
  const vector<double> ema = Forecast_EMA(prices, alpha, forecast_steps);
  const vector<double> trend = Forecast_linear_trend(prices, window, forecast_steps);
  if (momentum.size() != forecast_steps || sma.size() != forecast_steps ||
      ema.size() != forecast_steps || trend.size() != forecast_steps) return {};

  vector<double> predictions;
  for (size_t i = 0; i < forecast_steps; ++i) {
    const double forecast_price = coefficients[0] * momentum[i] +
      coefficients[1] * sma[i] + coefficients[2] * ema[i] + coefficients[3] * trend[i];
    if (!std::isfinite(forecast_price)) return {};
    predictions.push_back(forecast_price);
  }
  return predictions;
}

namespace {

string FormulaName(const ForecastFormula formula) {
  switch (formula) {
  case ForecastFormula::Invalid: return "Invalid";
  case ForecastFormula::SMA: return "SMA";
  case ForecastFormula::Momentum: return "Momentum";
  case ForecastFormula::EMA: return "EMA";
  case ForecastFormula::LinearTrend: return "LinearTrend";
  case ForecastFormula::Mixed: return "Mixed";
  }
  return "Unknown";
}

vector<double> Forecast_By_Settings(const vector<double>& prices,
                                   const ForecastSettings& settings,
                                   const size_t forecast_steps) {
  switch (settings.formula) {
  case ForecastFormula::SMA:
    return Forecast_SMA(prices, settings.window, forecast_steps);
  case ForecastFormula::Momentum:
    return Forecast_Momentum(prices, settings.window, forecast_steps);
  case ForecastFormula::EMA:
    return Forecast_EMA(prices, settings.alpha, forecast_steps);
  case ForecastFormula::LinearTrend:
    return Forecast_linear_trend(prices, settings.window, forecast_steps);
  case ForecastFormula::Mixed:
    return Forecast_Mixed(prices, settings.window, settings.alpha,
                          settings.coefficients, forecast_steps);
  case ForecastFormula::Invalid:
    return {};
  }
  return {};
}

} // namespace

std::optional<ConditionalForecast> Forecast_IfElse(
  const vector<double>& prices, const IfElseRule& rule, const size_t forecast_steps) {
  if (prices.empty() || rule.lookback_steps == 0 ||
      prices.size() <= rule.lookback_steps || forecast_steps == 0 ||
      !std::isfinite(rule.decline_threshold_percent) ||
      rule.decline_threshold_percent < 0) return std::nullopt;
  for (const double price : prices) if (!std::isfinite(price)) return std::nullopt;

  const size_t past_index = prices.size() - 1 - rule.lookback_steps;
  const double past_price = prices[past_index];
  if (past_price <= 0) return std::nullopt;
  const double change_percent = (prices.back() - past_price) / past_price * 100.0;
  const bool condition_met = change_percent <= -rule.decline_threshold_percent;
  const ForecastSettings& selected_settings =
    condition_met ? rule.if_decline : rule.otherwise;
  const vector<double> predictions =
    Forecast_By_Settings(prices, selected_settings, forecast_steps);
  if (predictions.size() != forecast_steps) return std::nullopt;

  return ConditionalForecast{condition_met, change_percent,
                             FormulaName(selected_settings.formula), predictions};
}

vector<ForecastResult> Calculate_IfElse(const vector<double>& prices,
                                        const IfElseRule& rule) {
  if (prices.size() < 2) return {};
  vector<ForecastResult> results;
  for (size_t target_index = 1; target_index < prices.size(); ++target_index) {
    vector<double> known_prices(prices.begin(), prices.begin() + target_index);
    const auto forecast = Forecast_IfElse(known_prices, rule, 1);
    if (!forecast.has_value()) continue;
    const double predicted_price = forecast->predicted_prices[0];
    results.push_back({target_index - 1, target_index, predicted_price,
                       prices[target_index], predicted_price - prices[target_index]});
  }
  return results;
}
