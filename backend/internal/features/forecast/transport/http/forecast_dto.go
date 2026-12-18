package forecasthttp

import (
	"fmt"
	"time"

	coreerrors "github.com/eternalpaininside/Algotrade.git/backend/internal/core/errors"
	forecastservice "github.com/eternalpaininside/Algotrade.git/backend/internal/features/forecast/service"
	forecastv1 "github.com/eternalpaininside/Algotrade.git/proto/forecast/v1"
)

type ForecastRequestDTO struct {
	ExchangeID int64     `json:"exchange_id"`
	Symbol     string    `json:"symbol"`
	Interval   string    `json:"interval"`
	From       time.Time `json:"from"`
	To         time.Time `json:"to"`
	Horizon    uint32    `json:"horizon"`
	Window     *uint32   `json:"window,omitempty"`

	Model *ModelSettingsDTO `json:"model,omitempty"`
	Rule  *IfElseRuleDTO    `json:"rule,omitempty"`
}

type ModelSettingsDTO struct {
	SMA         *WindowSettingsDTO `json:"sma,omitempty"`
	Momentum    *WindowSettingsDTO `json:"momentum,omitempty"`
	EMA         *EMASettingsDTO    `json:"ema,omitempty"`
	LinearTrend *WindowSettingsDTO `json:"linear_trend,omitempty"`
	Mixed       *MixedSettingsDTO  `json:"mixed,omitempty"`
}

type WindowSettingsDTO struct {
	Window uint32 `json:"window"`
}

type EMASettingsDTO struct {
	Alpha float64 `json:"alpha"`
}

type MixedSettingsDTO struct {
	Window         uint32  `json:"window"`
	Alpha          float64 `json:"alpha"`
	MomentumWeight float64 `json:"momentum_weight"`
	SMAWeight      float64 `json:"sma_weight"`
	EMAWeight      float64 `json:"ema_weight"`
	TrendWeight    float64 `json:"trend_weight"`
}

type IfElseRuleDTO struct {
	LookbackSteps           uint32            `json:"lookback_steps"`
	DeclineThresholdPercent float64           `json:"decline_threshold_percent"`
	IfDecline               *ModelSettingsDTO `json:"if_decline"`
	Otherwise               *ModelSettingsDTO `json:"otherwise"`
}

type ForecastResponseDTO struct {
	PredictedPrices []float64        `json:"predicted_prices"`
	FormulaUsed     string           `json:"formula_used"`
	RuleDecision    *RuleDecisionDTO `json:"rule_decision,omitempty"`
}

type RuleDecisionDTO struct {
	ConditionMet  bool    `json:"condition_met"`
	ChangePercent float64 `json:"change_percent"`
}

func (dto ModelSettingsDTO) toProto() (
	*forecastv1.ModelSettings,
	error,
) {
	count := 0

	for _, selected := range []bool{
		dto.SMA != nil,
		dto.Momentum != nil,
		dto.EMA != nil,
		dto.LinearTrend != nil,
		dto.Mixed != nil,
	} {
		if selected {
			count++
		}
	}

	if count != 1 {
		return nil, fmt.Errorf(
			"exactly one formula must be specified: %w",
			coreerrors.ErrInvalidArgument,
		)
	}

	model := &forecastv1.ModelSettings{}
	switch {
	case dto.SMA != nil:
		model.Formula = &forecastv1.ModelSettings_Sma{
			Sma: &forecastv1.WindowSettings{
				Window: dto.SMA.Window,
			},
		}

	case dto.Momentum != nil:
		model.Formula = &forecastv1.ModelSettings_Momentum{
			Momentum: &forecastv1.WindowSettings{
				Window: dto.Momentum.Window,
			},
		}

	case dto.EMA != nil:
		model.Formula = &forecastv1.ModelSettings_Ema{
			Ema: &forecastv1.EmaSettings{
				Alpha: dto.EMA.Alpha,
			},
		}

	case dto.LinearTrend != nil:
		model.Formula = &forecastv1.ModelSettings_LinearTrend{
			LinearTrend: &forecastv1.WindowSettings{
				Window: dto.LinearTrend.Window,
			},
		}

	case dto.Mixed != nil:
		model.Formula = &forecastv1.ModelSettings_Mixed{
			Mixed: &forecastv1.MixedSettings{
				Window:         dto.Mixed.Window,
				Alpha:          dto.Mixed.Alpha,
				MomentumWeight: dto.Mixed.MomentumWeight,
				SmaWeight:      dto.Mixed.SMAWeight,
				EmaWeight:      dto.Mixed.EMAWeight,
				TrendWeight:    dto.Mixed.TrendWeight,
			},
		}
	}

	return model, nil
}

func (dto IfElseRuleDTO) toProto() (
	*forecastv1.IfElseRule,
	error,
) {
	if dto.IfDecline == nil ||
		dto.Otherwise == nil {
		return nil, fmt.Errorf(
			"both if and else models are required: %w",
			coreerrors.ErrInvalidArgument,
		)
	}

	ifDecline, err := dto.IfDecline.toProto()
	if err != nil {
		return nil, fmt.Errorf("if_decline: %w", err)
	}

	otherwise, err := dto.Otherwise.toProto()
	if err != nil {
		return nil, fmt.Errorf("otherwise: %w", err)
	}

	return &forecastv1.IfElseRule{
		LookbackSteps:           dto.LookbackSteps,
		DeclineThresholdPercent: dto.DeclineThresholdPercent,
		IfDecline:               ifDecline,
		Otherwise:               otherwise,
	}, nil
}

func (dto ForecastRequestDTO) toServiceRequest() (
	forecastservice.ForecastRequest,
	error,
) {
	var empty forecastservice.ForecastRequest
	request := forecastservice.ForecastRequest{
		ExchangeID: dto.ExchangeID,
		Symbol:     dto.Symbol,
		Interval:   dto.Interval,
		From:       dto.From,
		To:         dto.To,
		Horizon:    dto.Horizon,
	}

	count := 0
	if dto.Window != nil {
		count++
	}
	if dto.Model != nil {
		count++
	}
	if dto.Rule != nil {
		count++
	}

	if count != 1 {
		return empty, fmt.Errorf(
			"exactly one window, model or rule is required: %w",
			coreerrors.ErrInvalidArgument,
		)
	}

	switch {
	case dto.Window != nil:
		request.Model = &forecastv1.ModelSettings{
			Formula: &forecastv1.ModelSettings_Sma{
				Sma: &forecastv1.WindowSettings{
					Window: *dto.Window,
				},
			},
		}

	case dto.Model != nil:
		model, err := dto.Model.toProto()
		if err != nil {
			return empty, err
		}

		request.Model = model

	case dto.Rule != nil:
		rule, err := dto.Rule.toProto()
		if err != nil {
			return empty, err
		}

		request.Rule = rule
	}

	return request, nil
}

func newForecastResponseDTO(
	result *forecastv1.ForecastResponse,
) ForecastResponseDTO {
	dto := ForecastResponseDTO{
		PredictedPrices: result.GetPredictedPrices(),
		FormulaUsed:     result.GetFormulaUsed().String(),
	}

	if decision := result.GetRuleDecision(); decision != nil {
		dto.RuleDecision = &RuleDecisionDTO{
			ConditionMet:  decision.GetConditionMet(),
			ChangePercent: decision.GetChangePercent(),
		}
	}

	return dto
}
