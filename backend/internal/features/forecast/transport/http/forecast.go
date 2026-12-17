package forecasthttp

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"

	coreerrors "github.com/eternalpaininside/Algotrade.git/backend/internal/core/errors"
	corelogger "github.com/eternalpaininside/Algotrade.git/backend/internal/core/logger"
	response "github.com/eternalpaininside/Algotrade.git/backend/internal/core/transport/http/response"
	server "github.com/eternalpaininside/Algotrade.git/backend/internal/core/transport/http/server"
	forecastservice "github.com/eternalpaininside/Algotrade.git/backend/internal/features/forecast/service"
	"go.uber.org/zap"
)

type ForecastService interface {
	ForecastSMA(
		ctx context.Context,
		request forecastservice.SMARequest,
	) ([]float64, error)
}

type ForecastHTTPHandler struct {
	service ForecastService
}

func NewHandler(
	service ForecastService,
) *ForecastHTTPHandler {
	return &ForecastHTTPHandler{
		service: service,
	}
}

func (h *ForecastHTTPHandler) Routes() []server.Route {
	return []server.Route{
		{
			Method:  http.MethodPost,
			Path:    "/forecast",
			Handler: h.forecast,
		},
	}
}

func (h *ForecastHTTPHandler) forecast(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	logger := corelogger.FromContext(ctx)
	reply := response.NewHTTPResponseHandler(
		logger,
		w,
	)

	decoder := json.NewDecoder(
		http.MaxBytesReader(w, r.Body, 4096),
	)
	decoder.DisallowUnknownFields()

	var body ForecastSMARequestDTO
	if err := decoder.Decode(
		&body,
	); err != nil {
		reply.ErrorResponse(
			fmt.Errorf(
				"%w: %v",
				coreerrors.ErrInvalidArgument,
				err,
			),
			"invalid forecast request",
		)
		return
	}
	if err := decoder.Decode(
		new(json.RawMessage),
	); err != io.EOF {
		reply.ErrorResponse(
			coreerrors.ErrInvalidArgument,
			"expected one JSON object",
		)
		return
	}
	if body.From.IsZero() ||
		!body.From.Before(body.To) {
		reply.ErrorResponse(
			coreerrors.ErrInvalidArgument,
			"invalid candle period",
		)
		return
	}

	logger.Debug(
		"calculate SMA forecast",
		zap.Int64("exchange_id", body.ExchangeID),
		zap.String("symbol", body.Symbol),
		zap.String("interval", body.Interval),
		zap.Uint32("window", body.Window),
		zap.Uint32("horizon", body.Horizon),
	)


	prices, err := h.service.ForecastSMA(
		ctx,
		body.toServiceRequest(),
	)
	if err != nil {
		reply.ErrorResponse(
			err,
			"could not calculate SMA for the selected candles",
		)
		return
	}

	reply.JSONResponse(
		ForecastSMAResponseDTO{
			PredictedPrices: prices,
		},
		http.StatusOK,
	)
}
