package forecastservice

import (
	"context"
	"fmt"
	"time"

	"github.com/eternalpaininside/Algotrade.git/backend/internal/core/domain"
	coreerrors "github.com/eternalpaininside/Algotrade.git/backend/internal/core/errors"
	forecastv1 "github.com/eternalpaininside/Algotrade.git/proto/forecast/v1"
)

type CandleReader interface {
	GetCandles(
		ctx context.Context,
		exchangeID int64,
		symbol, interval string,
		from, to time.Time,
	) ([]domain.Candle, error)
}

type ForecastClient interface {
	Forecast(
		ctx context.Context,
		request *forecastv1.ForecastRequest,
	) (*forecastv1.ForecastResponse, error)
}

type Service struct {
	candles CandleReader
	client  ForecastClient
}

func NewService(
	candles CandleReader,
	client ForecastClient,
) *Service {
	return &Service{
		candles: candles,
		client:  client,
	}
}

type ForecastRequest struct {
	ExchangeID int64
	Symbol     string
	Interval   string
	From       time.Time
	To         time.Time
	Horizon    uint32

	Model *forecastv1.ModelSettings
	Rule  *forecastv1.IfElseRule
}

func (s *Service) Forecast(
	ctx context.Context,
	request ForecastRequest,
) (*forecastv1.ForecastResponse, error) {
	if request.Horizon == 0 {
		return nil, fmt.Errorf(
			"horizon must be positive: %w",
			coreerrors.ErrInvalidArgument,
		)
	}

	if (request.Model == nil) == (request.Rule == nil) {
		return nil, fmt.Errorf(
			"exactly one model or rule must be specified: %w",
			coreerrors.ErrInvalidArgument,
		)
	}

	candles, err := s.candles.GetCandles(
		ctx,
		request.ExchangeID,
		request.Symbol,
		request.Interval,
		request.From,
		request.To,
	)
	if err != nil {
		return nil, fmt.Errorf(
			"get candles for forecast: %w",
			err,
		)
	}

	if len(candles) == 0 {
		return nil, fmt.Errorf(
			"no candles available: %w",
			coreerrors.ErrInvalidArgument,
		)
	}

	prices := make([]float64, 0, len(candles))

	for _, candle := range candles {
		prices = append(prices, candle.ClosePrice)
	}

	grpcRequest := &forecastv1.ForecastRequest{
		Prices:  prices,
		Horizon: request.Horizon,
	}

	switch {
	case request.Model != nil:
		grpcRequest.Strategy = &forecastv1.ForecastRequest_Model{
			Model: request.Model,
		}

	case request.Rule != nil:
		grpcRequest.Strategy = &forecastv1.ForecastRequest_Rule{
			Rule: request.Rule,
		}
	}

	result, err := s.client.Forecast(ctx, grpcRequest)
	if err != nil {
		return nil, fmt.Errorf(
			"calculate forecast: %w",
			err,
		)
	}

	return result, nil
}
