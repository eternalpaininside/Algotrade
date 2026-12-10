#include "forecast.h"
#include <iomanip>
#include <iostream>
#include <vector>

using std::cin;
using std::cout;
using std::vector;

namespace {

ForecastFormula ReadFormula(const string& question) {
  int choice = 0;
  cout << question;
  cin >> choice;

  if (!cin || choice < 1 || choice > 5) {
    return ForecastFormula::Invalid;
  }

  switch (choice) {
  case 1:
    return ForecastFormula::SMA;
  case 2:
    return ForecastFormula::Momentum;
  case 3:
    return ForecastFormula::EMA;
  case 4:
    return ForecastFormula::LinearTrend;
  case 5:
    return ForecastFormula::Mixed;
  default:
    return ForecastFormula::Invalid;
  }
}

string GetFormulaName(const ForecastFormula formula) {
  switch (formula) {
  case ForecastFormula::Invalid:
    return "Invalid";
  case ForecastFormula::SMA:
    return "SMA";
  case ForecastFormula::Momentum:
    return "Momentum";
  case ForecastFormula::EMA:
    return "EMA";
  case ForecastFormula::LinearTrend:
    return "LinearTrend";
  case ForecastFormula::Mixed:
    return "Mixed";
  }
  return "Unknown";
}

} // namespace

int main() {
  setlocale(LC_ALL, "RU");
  std::ios_base::sync_with_stdio(false);
  cin.tie(nullptr);

  vector<double> prices{
      100, 102, 101, 104, 105, 100, 101, 101, 103, 101.5
  };

  size_t window = 4;
  double alpha = 0.5;
  size_t forecast_steps = 3;
  size_t lookback_steps = 3;
  double decline_threshold_percent = 2.0;

  cout << "Размер окна (не меньше 2, не больше числа цен): ";
  if (!(cin >> window) || window < 2 || window >= prices.size()) {
    std::cerr << "Для этого расчета окно должно быть от 2 до количества цен минус 1\n";
    return 1;
  }

  cout << "Параметр alpha от 0 до 1 (для EMA): ";
  if (!(cin >> alpha) || !std::isfinite(alpha) || alpha <= 0 || alpha > 1) {
    std::cerr << "Alpha должен быть больше 0 и не больше 1\n";
    return 1;
  }

  vector<double> coefficients(4);
  cout << "Введите коэффициенты Momentum, SMA, EMA, Trend. Их сумма должна быть 1:\n";
  double coefficient_sum = 0;
  for (double& coefficient : coefficients) {
    if (!(cin >> coefficient) || !std::isfinite(coefficient) ||
        coefficient < 0 || coefficient > 1) {
      std::cerr << "Каждый коэффициент должен быть числом от 0 до 1\n";
      return 1;
    }
    coefficient_sum += coefficient;
  }
  if (std::abs(coefficient_sum - 1.0) > 1e-9) {
    std::cerr << "Сумма коэффициентов должна быть равна 1\n";
    return 1;
  }

  cout << "Сколько будущих шагов рассчитать? ";
  if (!(cin >> forecast_steps) || forecast_steps == 0) {
    std::cerr << "Количество шагов должно быть больше нуля\n";
    return 1;
  }

  cout << "За сколько последних интервалов проверять падение? ";
  if (!(cin >> lookback_steps) || lookback_steps == 0) {
    std::cerr << "Количество интервалов должно быть больше нуля\n";
    return 1;
  }

  cout << "Порог падения в процентах (например, 2): ";
  if (!(cin >> decline_threshold_percent) || !std::isfinite(decline_threshold_percent) ||
      decline_threshold_percent < 0) {
    std::cerr << "Порог должен быть числом не меньше нуля\n";
    return 1;
  }

  cout << "Формула при выполнении IF: 1 SMA, 2 Momentum, 3 EMA, 4 Trend, 5 Mixed\n";
  const ForecastFormula if_formula = ReadFormula("Введите номер формулы: ");
  cout << "Формула для ELSE: 1 SMA, 2 Momentum, 3 EMA, 4 Trend, 5 Mixed\n";
  const ForecastFormula else_formula = ReadFormula("Введите номер формулы: ");
  if (if_formula == ForecastFormula::Invalid || else_formula == ForecastFormula::Invalid) {
    std::cerr << "Нужно ввести номер формулы от 1 до 5\n";
    return 1;
  }

  const ForecastSettings if_settings{if_formula, window, alpha, coefficients};
  const ForecastSettings else_settings{else_formula, window, alpha, coefficients};
  const IfElseRule rule{
    lookback_steps,
    decline_threshold_percent,
    if_settings,
    else_settings
  };

  const vector<ForecastResult> momentum_results = Calculate_Momentum(prices, window);
  const vector<ForecastResult> sma_results = Calculate_SMA(prices, window);
  const vector<ForecastResult> ema_results = Calculate_EMA(prices, alpha);
  const vector<ForecastResult> trend_results = Calculate_linear_trend(prices, window);
  const vector<ForecastResult> mixed_results =
    Calculate_mixed(prices, window, alpha, coefficients);
  const vector<ForecastResult> rule_results = Calculate_IfElse(prices, rule);

  cout << "Window = " << window << '\n';
  cout << "Alpha = " << alpha << '\n';
  cout << "Forecast steps = " << forecast_steps << '\n';
  cout << "Rule: if change over " << lookback_steps << " intervals <= -"
    << decline_threshold_percent << "% then " << GetFormulaName(if_formula)
    << ", else " << GetFormulaName(else_formula) << '\n';
  cout << "Weights Momentum/SMA/EMA/Trend = "
    << coefficients[0] << " / " << coefficients[1] << " / "
    << coefficients[2] << " / " << coefficients[3] << '\n';

  cout << "------------\n";
  for (const auto& price : prices) {
    cout << price << " ";
  }
  cout << "\n------------\n";

  cout << std::fixed << std::setprecision(2);
  cout << std::left << std::setw(10) << "Origin"
    << std::setw(10) << "Target"
    << std::right << std::setw(10) << "Actual"
    << std::setw(12) << "Momentum"
    << std::setw(10) << "SMA"
    << std::setw(10) << "EMA"
    << std::setw(10) << "Trend"
    << std::setw(12) << "Mixed"
    << std::setw(17) << "Momentum diff"
    << std::setw(12) << "SMA diff"
    << std::setw(12) << "EMA diff"
    << std::setw(13) << "Trend diff"
    << std::setw(12) << "Mixed diff" << '\n';

  for (size_t i = 0; i < prices.size(); ++i) {
    cout << std::left;
    if (i >= 1) {
      cout << std::setw(10) << i - 1;
    } else {
      cout << std::setw(10) << "";
    }
    cout << std::setw(10) << i << std::right << std::setw(10) << prices[i];

    if (i >= window) cout << std::setw(12) << momentum_results[i - window].predicted_price;
    else cout << std::setw(12) << "";
    if (i >= window) cout << std::setw(10) << sma_results[i - window].predicted_price;
    else cout << std::setw(10) << "";
    if (i >= 1) cout << std::setw(10) << ema_results[i - 1].predicted_price;
    else cout << std::setw(10) << "";
    if (i >= window) cout << std::setw(10) << trend_results[i - window].predicted_price;
    else cout << std::setw(10) << "";
    if (i >= window) cout << std::setw(12) << mixed_results[i - window].predicted_price;
    else cout << std::setw(12) << "";

    if (i >= window) cout << std::setw(17) << momentum_results[i - window].difference;
    else cout << std::setw(17) << "";
    if (i >= window) cout << std::setw(12) << sma_results[i - window].difference;
    else cout << std::setw(12) << "";
    if (i >= 1) cout << std::setw(12) << ema_results[i - 1].difference;
    else cout << std::setw(12) << "";
    if (i >= window) cout << std::setw(13) << trend_results[i - window].difference;
    else cout << std::setw(13) << "";
    if (i >= window) cout << std::setw(12) << mixed_results[i - window].difference;
    else cout << std::setw(12) << "";
    cout << '\n';
  }

  const auto momentum_mae = Calculate_MAE(momentum_results, window);
  const auto sma_mae = Calculate_MAE(sma_results, window);
  const auto ema_mae = Calculate_MAE(ema_results, window);
  const auto trend_mae = Calculate_MAE(trend_results, window);
  const auto mixed_mae = Calculate_MAE(mixed_results, window);
  const auto rule_mae = Calculate_MAE(rule_results, 0);

  if (momentum_mae) cout << "MAE Momentum = " << *momentum_mae << '\n';
  else cout << "MAE Momentum посчитать невозможно\n";
  if (sma_mae) cout << "MAE SMA = " << *sma_mae << '\n';
  else cout << "MAE SMA посчитать невозможно\n";
  if (ema_mae) cout << "MAE EMA = " << *ema_mae << '\n';
  else cout << "MAE EMA посчитать невозможно\n";
  if (trend_mae) cout << "MAE Trend = " << *trend_mae << '\n';
  else cout << "MAE Trend посчитать невозможно\n";
  if (mixed_mae) cout << "MAE Mixed = " << *mixed_mae << '\n';
  else cout << "MAE Mixed посчитать невозможно\n";
  if (rule_mae) cout << "MAE пользовательского IF/ELSE = " << *rule_mae << '\n';
  else cout << "MAE пользовательского IF/ELSE посчитать невозможно\n";

  const auto rule_forecast = Forecast_IfElse(prices, rule, forecast_steps);
  if (!rule_forecast.has_value()) {
    std::cerr << "Не удалось применить правило. Проверьте параметры и количество данных\n";
    return 1;
  }

  cout << "\nИзменение за период: " << rule_forecast->change_percent << "%\n";
  cout << "Условие IF выполнено: " << (rule_forecast->condition_met ? "да" : "нет") << '\n';
  cout << "Выбрана формула: " << rule_forecast->formula_used << '\n';
  cout << "Будущие значения:\n";
  for (size_t i = 0; i < rule_forecast->predicted_prices.size(); ++i) {
    cout << "Шаг " << i + 1 << ": " << rule_forecast->predicted_prices[i] << '\n';
  }

  cout << "\n------------\n";
}
