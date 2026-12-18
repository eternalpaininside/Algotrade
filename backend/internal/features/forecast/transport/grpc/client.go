package forecastgrpc

import (
	"context"
	"fmt"
	"time"

	forecastv1 "github.com/eternalpaininside/Algotrade.git/proto/forecast/v1"
	"google.golang.org/grpc"
	"google.golang.org/grpc/credentials/insecure"
)

type Client struct {
	timeout time.Duration
	conn    *grpc.ClientConn
	service forecastv1.ForecastServiceClient
}

func NewClient(
	config Config,
) (*Client, error) {
	conn, err := grpc.NewClient(
		config.Address,
		grpc.WithTransportCredentials(insecure.NewCredentials()),
	)
	if err != nil {
		return nil, fmt.Errorf(
			"create forecast gRPC client: %w",
			err,
		)
	}

	return &Client{
		timeout: config.Timeout,
		conn:    conn,
		service: forecastv1.NewForecastServiceClient(conn),
	}, nil
}

func (c *Client) Close() error {
	return c.conn.Close()
}

func (c *Client) ForecastSMA(
	ctx context.Context,
	prices []float64,
	window, horizon uint32,
) ([]float64, error) {
	ctx, cancel := context.WithTimeout(ctx, c.timeout)
	defer cancel()

	response, err := c.service.Forecast(
		ctx,
		&forecastv1.ForecastRequest{
			Prices:  prices,
			Horizon: horizon,
			Strategy: &forecastv1.ForecastRequest_Model{
				Model: &forecastv1.ModelSettings{
					Formula: &forecastv1.ModelSettings_Sma{
						Sma: &forecastv1.WindowSettings{
							Window: window,
						},
					},
				},
			},
		},
	)
	if err != nil {
		return nil, fmt.Errorf(
			"forecast SMA: %w",
			err,
		)
	}

	return response.GetPredictedPrices(), nil
}
