package marketservice

import (
	"context"
	"fmt"
	"time"

	"github.com/eternalpaininside/Algotrade.git/backend/internal/core/domain"
)

func (s *MarketDataService) GetCandles(
	ctx context.Context,
	exchangeID int64,
	symbol, interval string,
	from, to time.Time,
) ([]domain.Candle, error) {
	candles, err := s.EnsureCandles(
		ctx,
		exchangeID,
		symbol,
		interval,
		from,
		to,
	)
	if err != nil {
		return nil, fmt.Errorf(
			"ensure candles: %w",
			err,
		)
	}

	return candles, nil
}
