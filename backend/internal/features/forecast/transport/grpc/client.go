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

func (c *Client) Forecast(
	ctx context.Context,
	request *forecastv1.ForecastRequest,
) (*forecastv1.ForecastResponse, error) {
	ctx, cancel := context.WithTimeout(ctx, c.timeout)
	defer cancel()

	response, err := c.service.Forecast(
		ctx,
		request,
	)
	if err != nil {
		return nil, fmt.Errorf(
			"calculate forecast: %w",
			err,
		)
	}

	return response, nil
}
