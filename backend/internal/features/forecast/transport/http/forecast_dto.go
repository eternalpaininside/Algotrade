package forecasthttp

import (
	"time"

	forecastservice "github.com/eternalpaininside/Algotrade.git/backend/internal/features/forecast/service"
)

type ForecastSMARequestDTO struct {
	ExchangeID int64     `json:"exchange_id"`
	Symbol     string    `json:"symbol"`
	Interval   string    `json:"interval"`
	From       time.Time `json:"from"`
	To         time.Time `json:"to"`
	Window     uint32    `json:"window"`
	Horizon    uint32    `json:"horizon"`
}

type ForecastSMAResponseDTO struct {
	PredictedPrices []float64 `json:"predicted_prices"`
}

func (dto ForecastSMARequestDTO) toServiceRequest() forecastservice.SMARequest {
	return forecastservice.SMARequest{
		ExchangeID: dto.ExchangeID,
		Symbol:     dto.Symbol,
		Interval:   dto.Interval,
		From:       dto.From,
		To:         dto.To,
		Window:     dto.Window,
		Horizon:    dto.Horizon,
	}
}
