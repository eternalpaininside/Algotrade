package marketservice

import (
	"context"
	"fmt"
	"strings"
	"time"

	"github.com/eternalpaininside/Algotrade.git/backend/internal/core/domain"
	coreerrors "github.com/eternalpaininside/Algotrade.git/backend/internal/core/errors"
)

// Bound the amount of work performed by a single automatic collection.
const (
	maxEnsureCandles = 10_000
	maxMissingRanges = 32
)

type candleRange struct {
	from, to time.Time
}

func (s *MarketDataService) EnsureCandles(
	ctx context.Context,
	exchangeID int64,
	symbol, interval string,
	from, to time.Time,
) ([]domain.Candle, error) {
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	if exchangeID <= 0 ||
		exchangeID != s.exchangeID {
		return nil, fmt.Errorf(
			"unsupported exchange id %d: %w",
			exchangeID,
			coreerrors.ErrInvalidArgument,
		)
	}

	if !from.Before(to) {
		return nil, fmt.Errorf(
			"unsupported candle period: %w",
			coreerrors.ErrInvalidArgument,
		)
	}

	symbol = strings.ToUpper(strings.TrimSpace(symbol))
	if symbol == "" {
		return nil, fmt.Errorf(
			"invalid symbol or candle period: %w",
			coreerrors.ErrInvalidArgument,
		)
	}

	interval = strings.TrimSpace(interval)
	if interval == "" {
		return nil, fmt.Errorf(
			"empty candle interval: %w",
			coreerrors.ErrInvalidArgument,
		)
	}

	step, err := candleIntervalDuration(interval)
	if err != nil {
		return nil, err
	}

	from = from.UTC()
	start := from.Truncate(step)
	if start.Before(from) {
		start = start.Add(step)
	}

	end := to.UTC().Truncate(step)
	closedUntil := time.Now().UTC().Truncate(step)

	if end.After(closedUntil) {
		end = closedUntil
	}

	if !start.Before(end) {
		return []domain.Candle{}, nil
	}

	if end.Sub(start)/step > maxEnsureCandles {
		return nil, fmt.Errorf(
			"requested more than %d candles: %w",
			maxEnsureCandles,
			coreerrors.ErrTooLarge,
		)
	}

	candles, err := s.repository.GetCandles(
		ctx,
		exchangeID,
		symbol,
		interval,
		start,
		end,
	)
	if err != nil {
		return nil, fmt.Errorf(
			"get candles from repository: %w",
			err,
		)
	}

	missing := findMissingRanges(
		candles,
		start,
		end,
		step,
	)
	if len(missing) == 0 {
		return candles, nil
	}
	if len(missing) > maxMissingRanges {
		missing = []candleRange{{from: start, to: end}}
	}

	for _, gap := range missing {
		if err := ctx.Err(); err != nil {
			return nil, err
		}

		if _, err := s.CollectCandles(
			ctx,
			symbol,
			interval,
			gap.from,
			gap.to,
		); err != nil {
			return nil, fmt.Errorf(
				"collect missing candles [%s, %s): %w",
				gap.from,
				gap.to,
				err,
			)
		}
	}

	candles, err = s.repository.GetCandles(
		ctx,
		exchangeID,
		symbol,
		interval,
		start,
		end,
	)
	if err != nil {
		return nil, fmt.Errorf(
			"get collected candles: %w",
			err,
		)
	}

	if remaining := findMissingRanges(
		candles,
		start,
		end,
		step,
	); len(remaining) != 0 {
		return nil, fmt.Errorf(
			"incomplete candle history: missing [%s, %s): %w",
			remaining[0].from,
			remaining[0].to,
			coreerrors.ErrNotFound,
		)
	}

	return candles, nil
}

func candleIntervalDuration(
	interval string,
) (time.Duration, error) {
	switch interval {
	case "1h":
		return time.Hour, nil

	case "1d":
		return 24 * time.Hour, nil

	default:
		return 0, fmt.Errorf(
			"unsupported candle interval %q: %w",
			interval,
			coreerrors.ErrInvalidArgument,
		)
	}
}

func findMissingRanges(
	candles []domain.Candle,
	from, to time.Time,
	step time.Duration,
) []candleRange {
	var missing []candleRange
	cursor := from

	for _, candle := range candles {
		opened := candle.OpenedAt
		if opened.Before(cursor) ||
			!opened.Before(to) {
			continue
		}
		if opened.Sub(from)%step != 0 {
			continue
		}
		if opened.After(cursor) {
			missing = append(missing, candleRange{
				from: cursor,
				to:   opened,
			})
		}

		cursor = opened.Add(step)
	}
	if cursor.Before(to) {
		missing = append(missing, candleRange{
			from: cursor,
			to:   to,
		})
	}

	return missing
}
