#pragma once
#include <cstddef>
#include <iostream>
#include <vector>
#include <algorithm>
#include <cmath>
#include <optional>
#include <string>

using std::cin;
using std::cout;
using std::abs;
using std::vector;
using std::string;

struct ForecastResult {
  size_t origin_index; // Последняя известная цена на момент прогноза
  size_t target_index; // Индекс цены, которую пытаемся предсказать
  double predicted_price; // Предсказанная цена
  double actual_price; // Реальная цена из исторических данных
  double difference; // predicted_price - actual_price
};

enum class ForecastFormula {
  Invalid,
  SMA,
  Momentum,
  EMA,
  LinearTrend,
  Mixed
};

struct ForecastSettings {
  ForecastFormula formula;
  size_t window;
  double alpha;
  vector<double> coefficients;
};

struct IfElseRule {
  size_t lookback_steps; // За сколько последних интервалов измеряем изменение
  double decline_threshold_percent; // Порог падения в процентах
  ForecastSettings if_decline; // Формула, если условие падения выполнено
  ForecastSettings otherwise; // Формула, если условие не выполнено
};

struct ConditionalForecast {
  bool condition_met;
  double change_percent;
  string formula_used;
  vector<double> predicted_prices;
};

vector<ForecastResult> Calculate_SMA(const vector<double>& prices, const size_t window);
vector<double> Forecast_SMA(const vector<double>& prices, const size_t window, const size_t forecast_steps);

std::optional<double> Calculate_MAE(const vector<ForecastResult>& results,
                                    size_t first_target_index);

vector<ForecastResult> Calculate_Momentum(const vector<double>& prices, const size_t window);
vector<double> Forecast_Momentum(const vector<double>& prices, const size_t window, const size_t forecast_steps);

vector<ForecastResult> Calculate_EMA(const vector<double>& prices, const double alpha);
vector<double> Forecast_EMA(const vector<double>& prices, const double alpha, const size_t forecast_steps);

vector<ForecastResult> Calculate_linear_trend(const vector<double>& prices, const size_t window);
vector<double> Forecast_linear_trend(const vector<double>& prices, const size_t window, const size_t forecast_steps);

vector<ForecastResult> Calculate_mixed(const vector<double>& prices, const size_t window,
                                       const double alpha, const vector<double>& coefficients);
vector<double> Forecast_Mixed(const vector<double>& prices, const size_t window,
                              const double alpha, const vector<double>& coefficients,
                              const size_t forecast_steps);

std::optional<ConditionalForecast> Forecast_IfElse(
  const vector<double>& prices,
  const IfElseRule& rule,
  const size_t forecast_steps);

vector<ForecastResult> Calculate_IfElse(
  const vector<double>& prices,
  const IfElseRule& rule);
