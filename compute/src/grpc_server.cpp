#include "forecast.h"
#include "forecast/v1/forecast.grpc.pb.h"

#include <grpcpp/grpcpp.h>

#include <algorithm>
#include <cmath>
#include <cstddef>
#include <cstdint>
#include <exception>
#include <iostream>
#include <memory>
#include <new>
#include <optional>
#include <string>
#include <utility>
#include <vector>

namespace {

namespace pb = forecast::v1;
using grpc::Status;
using grpc::StatusCode;

// Ограничения прототипа. Алгоритмы ядра используют циклы по окну,
// поэтому отдельно ограничиваем объём вычислений.
constexpr std::size_t kMaxPrices = 100000;
constexpr std::size_t kMaxHorizon = 10000;
constexpr std::size_t kMaxWindowWork = 10000000;

Status Invalid(const std::string& message) {
  return Status(StatusCode::INVALID_ARGUMENT, message);
}

Status LimitExceeded(const std::string& message) {
  return Status(StatusCode::RESOURCE_EXHAUSTED, message);
}

Status NumericalError() {
  return Status(StatusCode::OUT_OF_RANGE,
                "Forecast calculation produced an invalid numerical result");
}

Status Cancelled() {
  return Status(StatusCode::CANCELLED, "Request cancelled");
}

// Проверяем входные цены и преобразуем массив Protobuf в std::vector.
Status ReadPrices(const google::protobuf::RepeatedField<double>& input,
                  std::vector<double>& prices) {
  if (input.empty()) {
    return Invalid("prices must not be empty");
  }
  if (static_cast<std::size_t>(input.size()) > kMaxPrices) {
    return LimitExceeded("Too many prices");
  }
  for (const double price : input) {
    if (!std::isfinite(price)) {
      return Invalid("All prices must be finite");
    }
  }
  prices.assign(input.begin(), input.end());
  return Status::OK;
}

bool ValidAlpha(double alpha) {
  return std::isfinite(alpha) && alpha > 0.0 && alpha <= 1.0;
}

bool ValidWeights(const std::vector<double>& weights) {
  if (weights.size() != 4) {
    return false;
  }
  double sum = 0.0;
  for (const double weight : weights) {
    if (!std::isfinite(weight) || weight < 0.0 || weight > 1.0) {
      return false;
    }
    sum += weight;
  }
  return std::abs(sum - 1.0) <= 1e-9;
}

// Преобразуем oneof из Protobuf в настройки вычислительного ядра.
Status ReadModel(const pb::ModelSettings& model, std::size_t price_count,
                 std::size_t horizon, ForecastSettings& settings) {
  settings = ForecastSettings{ForecastFormula::Invalid, 0, 0.0, {}};
  switch (model.formula_case()) {
    case pb::ModelSettings::kSma:
      settings.formula = ForecastFormula::SMA;
      settings.window = model.sma().window();
      break;
    case pb::ModelSettings::kMomentum:
      settings.formula = ForecastFormula::Momentum;
      settings.window = model.momentum().window();
      break;
    case pb::ModelSettings::kEma:
      settings.formula = ForecastFormula::EMA;
      settings.alpha = model.ema().alpha();
      break;
    case pb::ModelSettings::kLinearTrend:
      settings.formula = ForecastFormula::LinearTrend;
      settings.window = model.linear_trend().window();
      break;
    case pb::ModelSettings::kMixed: {
      const auto& mixed = model.mixed();
      settings.formula = ForecastFormula::Mixed;
      settings.window = mixed.window();
      settings.alpha = mixed.alpha();
      // Порядок коэффициентов должен совпадать с Forecast_Mixed в forecast.cpp.
      settings.coefficients = {mixed.momentum_weight(), mixed.sma_weight(),
                               mixed.ema_weight(), mixed.trend_weight()};
      break;
    }
    case pb::ModelSettings::FORMULA_NOT_SET:
    default:
      return Invalid("A model formula must be selected");
  }

  if (settings.formula != ForecastFormula::EMA) {
    const std::size_t min_window =
        settings.formula == ForecastFormula::SMA ? 1 : 2;
    if (settings.window < min_window || settings.window > price_count) {
      return Invalid("window is outside the valid range for this model");
    }
  }

  if (settings.formula == ForecastFormula::EMA ||
      settings.formula == ForecastFormula::Mixed) {
    if (!ValidAlpha(settings.alpha)) {
      return Invalid("alpha must be in the interval (0, 1]");
    }
  }

  if (settings.formula == ForecastFormula::Mixed &&
      !ValidWeights(settings.coefficients)) {
    return Invalid("Mixed weights must be in [0, 1] and sum to 1");
  }

  if ((settings.formula == ForecastFormula::SMA ||
       settings.formula == ForecastFormula::Momentum ||
       settings.formula == ForecastFormula::Mixed) &&
      horizon > kMaxWindowWork / settings.window) {
    return LimitExceeded("window and horizon require too much computation");
  }
  return Status::OK;
}

// Проверяем обе ветки, даже если выполняться будет только одна из них.
Status ReadRule(const pb::IfElseRule& input, const std::vector<double>& prices,
                std::size_t horizon, IfElseRule& rule) {
  if (input.lookback_steps() == 0 || input.lookback_steps() >= prices.size()) {
    return Invalid("lookback_steps must be between 1 and prices.size() - 1");
  }
  if (!std::isfinite(input.decline_threshold_percent()) ||
      input.decline_threshold_percent() < 0.0) {
    return Invalid("decline_threshold_percent must be finite and non-negative");
  }
  if (!input.has_if_decline() || !input.has_otherwise()) {
    return Invalid("Both IF and ELSE models must be specified");
  }
  rule.lookback_steps = input.lookback_steps();
  rule.decline_threshold_percent = input.decline_threshold_percent();
  if (prices[prices.size() - 1 - rule.lookback_steps] <= 0.0) {
    return Invalid("The lookback reference price must be positive");
  }

  const auto if_status = ReadModel(input.if_decline(), prices.size(), horizon,
                                   rule.if_decline);
  if (!if_status.ok()) {
    return Status(if_status.error_code(),
                  "if_decline: " + if_status.error_message());
  }
  const auto else_status = ReadModel(input.otherwise(), prices.size(), horizon,
                                     rule.otherwise);
  if (!else_status.ok()) {
    return Status(else_status.error_code(),
                  "otherwise: " + else_status.error_message());
  }
  return Status::OK;
}

// Явно сопоставляем перечисления ядра и сетевого контракта.
pb::ForecastFormula ToProtoFormula(ForecastFormula formula) {
  switch (formula) {
    case ForecastFormula::SMA:
      return pb::FORECAST_FORMULA_SMA;
    case ForecastFormula::Momentum:
      return pb::FORECAST_FORMULA_MOMENTUM;
    case ForecastFormula::EMA:
      return pb::FORECAST_FORMULA_EMA;
    case ForecastFormula::LinearTrend:
      return pb::FORECAST_FORMULA_LINEAR_TREND;
    case ForecastFormula::Mixed:
      return pb::FORECAST_FORMULA_MIXED;
    case ForecastFormula::Invalid:
    default:
      return pb::FORECAST_FORMULA_UNSPECIFIED;
  }
}

// Передаём вычисления существующим функциям из forecast.cpp.
std::vector<double> RunModel(const std::vector<double>& prices,
                             const ForecastSettings& settings,
                             std::size_t horizon) {
  switch (settings.formula) {
    case ForecastFormula::SMA:
      return Forecast_SMA(prices, settings.window, horizon);
    case ForecastFormula::Momentum:
      return Forecast_Momentum(prices, settings.window, horizon);
    case ForecastFormula::EMA:
      return Forecast_EMA(prices, settings.alpha, horizon);
    case ForecastFormula::LinearTrend:
      return Forecast_linear_trend(prices, settings.window, horizon);
    case ForecastFormula::Mixed:
      return Forecast_Mixed(prices, settings.window, settings.alpha,
                            settings.coefficients, horizon);
    case ForecastFormula::Invalid:
    default:
      return {};
  }
}

class ForecastServiceImpl final : public pb::ForecastService::Service {
public:
  // Исторический прогноз SMA: возвращаем индекс и прогноз для каждой точки.
  Status CalculateSMA(grpc::ServerContext* context,
                      const pb::CalculateSMARequest* request,
                      pb::CalculateSMAResponse* response) override {
    try {
      if (context->IsCancelled()) {
        return Cancelled();
      }
      std::vector<double> prices;
      const auto status = ReadPrices(request->prices(), prices);
      if (!status.ok()) {
        return status;
      }
      const std::size_t window = request->window();
      if (window == 0 || window >= prices.size()) {
        return Invalid("Historical SMA requires 1 <= window < prices.size()");
      }
      if (prices.size() - window > kMaxWindowWork / window) {
        return LimitExceeded("Historical SMA requires too much computation");
      }

      const auto results = Calculate_SMA(prices, window);
      if (context->IsCancelled()) {
        return Cancelled();
      }
      if (results.size() != prices.size() - window) {
        return Status(StatusCode::INTERNAL, "Unexpected number of SMA results");
      }
      for (const auto& result : results) {
        if (!std::isfinite(result.predicted_price)) {
          return NumericalError();
        }
      }
      for (const auto& result : results) {
        auto* point = response->add_predictions();
        point->set_target_index(static_cast<std::uint32_t>(result.target_index));
        point->set_predicted_price(result.predicted_price);
      }
      return Status::OK;
    } catch (const std::bad_alloc&) {
      return LimitExceeded("Not enough memory to calculate SMA");
    } catch (const std::exception&) {
      return Status(StatusCode::INTERNAL, "SMA calculation failed");
    }
  }

  // Будущий прогноз: выполняем выбранную модель или условное правило.
  Status Forecast(grpc::ServerContext* context,
                  const pb::ForecastRequest* request,
                  pb::ForecastResponse* response) override {
    try {
      if (context->IsCancelled()) {
        return Cancelled();
      }
      const std::size_t horizon = request->horizon();
      if (horizon == 0) {
        return Invalid("horizon must be positive");
      }
      if (horizon > kMaxHorizon) {
        return LimitExceeded("Forecast horizon is too large");
      }
      std::vector<double> prices;
      const auto status = ReadPrices(request->prices(), prices);
      if (!status.ok()) {
        return status;
      }

      std::vector<double> predictions;
      ForecastFormula formula = ForecastFormula::Invalid;
      std::optional<ConditionalForecast> decision;

      switch (request->strategy_case()) {
        case pb::ForecastRequest::kModel: {
          ForecastSettings settings{};
          const auto model_status = ReadModel(request->model(), prices.size(),
                                              horizon, settings);
          if (!model_status.ok()) {
            return model_status;
          }
          predictions = RunModel(prices, settings, horizon);
          formula = settings.formula;
          break;
        }
        case pb::ForecastRequest::kRule: {
          IfElseRule rule{};
          const auto rule_status = ReadRule(request->rule(), prices, horizon,
                                            rule);
          if (!rule_status.ok()) {
            return rule_status;
          }
          decision = Forecast_IfElse(prices, rule, horizon);
          if (!decision || !std::isfinite(decision->change_percent)) {
            return NumericalError();
          }
          formula = decision->condition_met ? rule.if_decline.formula
                                            : rule.otherwise.formula;
          predictions = std::move(decision->predicted_prices);
          break;
        }
        case pb::ForecastRequest::STRATEGY_NOT_SET:
        default:
          return Invalid("Either model or rule must be specified");
      }

      if (context->IsCancelled()) {
        return Cancelled();
      }
      if (predictions.size() != horizon ||
          !std::all_of(predictions.begin(), predictions.end(),
                       [](double price) { return std::isfinite(price); })) {
        return NumericalError();
      }
      const auto proto_formula = ToProtoFormula(formula);
      if (proto_formula == pb::FORECAST_FORMULA_UNSPECIFIED) {
        return Status(StatusCode::INTERNAL, "Unknown calculated formula");
      }

      for (const double price : predictions) {
        response->add_predicted_prices(price);
      }
      response->set_formula_used(proto_formula);
      if (decision) {
        auto* rule_decision = response->mutable_rule_decision();
        rule_decision->set_condition_met(decision->condition_met);
        rule_decision->set_change_percent(decision->change_percent);
      }
      return Status::OK;
    } catch (const std::bad_alloc&) {
      return LimitExceeded("Not enough memory to calculate forecast");
    } catch (const std::exception&) {
      return Status(StatusCode::INTERNAL, "Forecast calculation failed");
    }
  }
};

} // Пространство имён

int main(int argc, char* argv[]) {
  if (argc > 2) {
    std::cerr << "Usage: grpc_server [host:port]\n";
    return 1;
  }
  // По умолчанию слушаем только локальный интерфейс: TLS и авторизация отсутствуют.
  // Для закрытой сети Docker можно передать адрес 0.0.0.0:50051.
  const std::string address = argc == 2 ? argv[1] : "127.0.0.1:50051";
  ForecastServiceImpl service;
  grpc::ServerBuilder builder;
  int selected_port = 0;
  builder.AddListeningPort(address, grpc::InsecureServerCredentials(),
                           &selected_port);
  builder.RegisterService(&service);

  std::unique_ptr<grpc::Server> server = builder.BuildAndStart();
  if (!server || selected_port == 0) {
    std::cerr << "Failed to start forecast gRPC server at " << address << '\n';
    return 1;
  }
  std::cout << "Forecast gRPC server listening on " << address
            << " (port " << selected_port << ")" << std::endl;
  server->Wait();
  return 0;
}
