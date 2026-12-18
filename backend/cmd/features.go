package main

import (
	"context"
	"fmt"

	postgrepool "github.com/eternalpaininside/Algotrade.git/backend/internal/core/repository/postgres/pool"
	forecastservice "github.com/eternalpaininside/Algotrade.git/backend/internal/features/forecast/service"
	forecastgrpc "github.com/eternalpaininside/Algotrade.git/backend/internal/features/forecast/transport/grpc"
	marketdatapostgres "github.com/eternalpaininside/Algotrade.git/backend/internal/features/marketdata/repository/postgre"
	marketservice "github.com/eternalpaininside/Algotrade.git/backend/internal/features/marketdata/service"
	marketbinance "github.com/eternalpaininside/Algotrade.git/backend/internal/features/marketdata/transport/binance"
	markethttp "github.com/eternalpaininside/Algotrade.git/backend/internal/features/marketdata/transport/http"
	userpostgres "github.com/eternalpaininside/Algotrade.git/backend/internal/features/users/repository/postgres"
	usersservice "github.com/eternalpaininside/Algotrade.git/backend/internal/features/users/service"
	usershttp "github.com/eternalpaininside/Algotrade.git/backend/internal/features/users/transport/http"
)

func newUsersFeature(pool *postgrepool.ConnectionPool) (*usershttp.UserHTTPHandler, *usershttp.AuthHandler) {
	repo := userpostgres.NewUserRepository(pool)
	service := usersservice.NewUserService(repo)
	auth := usersservice.NewAuthentication(repo)

	return usershttp.NewUserHTTPHandler(service), usershttp.NewAuthHandler(auth)
}

type marketDataFeature struct {
	service   *marketservice.MarketDataService
	transport *markethttp.MarketHTTPHandler
}

func newMarketDataFeature(
	ctx context.Context,
	pool *postgrepool.ConnectionPool,
) (marketDataFeature, error) {
	var empty marketDataFeature
	exchangeID, err := lookupBinanceExhcangeID(
		ctx,
		pool,
	)
	if err != nil {
		return empty, err
	}

	client, err := marketbinance.NewClient(marketbinance.Config{
		ExchangeID: exchangeID,
	})
	if err != nil {
		return empty, fmt.Errorf(
			"create Binance client: %w",
			err,
		)
	}

	repo := marketdatapostgres.NewCandleRepository(pool)
	service := marketservice.NewMarketDataService(
		client,
		repo,
		exchangeID,
	)

	return marketDataFeature{
		service: service,
		transport: markethttp.NewMarketHTTPHandler(
			service,
			exchangeID,
		),
	}, nil
}

func lookupBinanceExhcangeID(
	ctx context.Context,
	pool *postgrepool.ConnectionPool,
) (int64, error) {
	const query = `
	SELECT exchange_id
	FROM algotrade.exchanges
	WHERE code = $1;
	`

	lookupCtx, cancel := context.WithTimeout(
		ctx,
		pool.OpTimeout(),
	)
	defer cancel()

	var exchangeID int64
	if err := pool.QueryRow(
		lookupCtx,
		query,
		"binance",
	).Scan(&exchangeID); err != nil {
		return 0, fmt.Errorf(
			"find Binance exhcange: %w",
			err,
		)
	}

	return exchangeID, nil
}

func newForecastFeature(
	candles forecastservice.CandleReader,
) (*forecastservice.Service, func() error, error) {
	config, err := forecastgrpc.NewConfig()
	if err != nil {
		return nil, nil, err
	}

	client, err := forecastgrpc.NewClient(config)
	if err != nil {
		return nil, nil, err
	}

	service := forecastservice.NewService(
		candles,
		client,
	)
	return service, client.Close, nil
}
