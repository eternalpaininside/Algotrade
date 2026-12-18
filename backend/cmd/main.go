package main

import (
	"context"
	"errors"
	"fmt"
	"log"
	"net/http"
	"os/signal"
	"syscall"

	corelogger "github.com/eternalpaininside/Algotrade.git/backend/internal/core/logger"
	postgrepool "github.com/eternalpaininside/Algotrade.git/backend/internal/core/repository/postgres/pool"
	coremiddleware "github.com/eternalpaininside/Algotrade.git/backend/internal/core/transport/http/middleware"
	corehttpserver "github.com/eternalpaininside/Algotrade.git/backend/internal/core/transport/http/server"
	forecasthttp "github.com/eternalpaininside/Algotrade.git/backend/internal/features/forecast/transport/http"
)

func main() {
	ctx, cancel := signal.NotifyContext(
		context.Background(),
		syscall.SIGINT,
		syscall.SIGTERM,
	)
	defer cancel()

	if err := run(ctx); err != nil {
		log.Fatal(err)
	}
}

func run(ctx context.Context) error {
	logger, err := corelogger.NewLogger(
		corelogger.NewConfigMust(),
	)
	if err != nil {
		return fmt.Errorf(
			"init application logger: %w",
			err,
		)
	}
	defer logger.Close()

	logger.Debug("initializing pg connection pool")
	pool, err := postgrepool.NewConnectionPool(
		ctx,
		postgrepool.NewConfigMust(),
	)
	if err != nil {
		return fmt.Errorf(
			"init postgres connection pool: %w",
			err,
		)
	}
	defer pool.Close()

	logger.Debug("initializing users feature start")
	users, auth := newUsersFeature(pool)
	logger.Debug("initializing users feature complete succesfully")

	logger.Debug("initializing market data start")
	market, err := newMarketDataFeature(ctx, pool)
	if err != nil {
		return fmt.Errorf(
			"initializing market data: %w",
			err,
		)
	}
	logger.Debug("initializing market data complete succesfully")

	logger.Debug("initializing forecast feature")
	forecast, closeForecast, err := newForecastFeature(market.service)
	if err != nil {
		return fmt.Errorf(
			"init forecast feature: %w",
			err,
		)
	}
	defer closeForecast()
	logger.Debug("initialized forecast feature")

	logger.Debug("initializing router and register routes")
	router := corehttpserver.NewApiRouter(
		corehttpserver.ApiVersion1,
	)
	router.RegisterRoutes(users.Routes()...)
	router.RegisterRoutes(auth.Routes()...)
	router.RegisterRoutes(market.transport.Routes()...)
	router.RegisterRoutes(forecasthttp.NewHandler(forecast).Routes()...)
	logger.Debug("routes registration complete")

	logger.Debug("initializing HTTP server")
	server := corehttpserver.NewHTTPServer(
		corehttpserver.NewConfigMust(),
		logger,
		coremiddleware.RequestID(),
		coremiddleware.Logging(logger),
		coremiddleware.Panic(),
		coremiddleware.Trace(),
	)
	server.RegisterAPIRoutes(router)
	logger.Debug("HTTP server initialized succesfully")

	logger.Debug("server run")
	if err := server.Run(ctx); err != nil &&
		!errors.Is(err, http.ErrServerClosed) {
		return fmt.Errorf(
			"run HTTP server: %w",
			err,
		)
	}

	return nil
}
