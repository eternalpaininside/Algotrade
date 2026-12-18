package forecastservice

import (
	"context"
	"fmt"
	"time"

	"github.com/eternalpaininside/Algotrade.git/backend/internal/core/domain"
	coreerrors "github.com/eternalpaininside/Algotrade.git/backend/internal/core/errors"
)

type CandleReader interface {
	GetCandles(
		ctx context.Context,
		exchangeID int64,
		symbol, interval string,
		from, to time.Time,
	) ([]domain.Candle, error)
}

type SMAClient interface {
	ForecastSMA(
		ctx context.Context,
		prices []float64,
		window, horizon uint32,
	) ([]float64, error)
}

type Service struct {
	candles CandleReader
	client  SMAClient
}

func NewService(
	candles CandleReader,
	client SMAClient,
) *Service {
	return &Service{
		candles: candles,
		client:  client,
	}
}

type SMARequest struct {
	ExchangeID int64
	Symbol     string
	Interval   string
	From       time.Time
	To         time.Time
	Window     uint32
	Horizon    uint32
}

func (s *Service) ForecastSMA(
	ctx context.Context,
	request SMARequest,
) ([]float64, error) {
	if request.Window == 0 ||
		request.Horizon == 0 {
		return nil, fmt.Errorf(
			"window and horizon must be positive: %w",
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
			"get candles for SMA forecast: %w",
			err,
		)
	}

	if uint64(request.Window) > uint64(len(candles)) {
		return nil, fmt.Errorf(
			"SMA window %d exceeds available canlde count %d: %w",
			request.Window,
			len(candles),
			coreerrors.ErrInvalidArgument,
		)
	}

	prices := make([]float64, 0, len(candles))
	for _, candle := range candles {
		prices = append(prices, candle.ClosePrice)
	}

	predictions, err := s.client.ForecastSMA(
		ctx,
		prices,
		request.Window,
		request.Horizon,
	)
	if err != nil {
		return nil, fmt.Errorf(
			"calculate SMA forecast: %w",
			err,
		)
	}

	return predictions, nil
}
