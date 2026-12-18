package forecastgrpc

import (
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/kelseyhightower/envconfig"
)

type Config struct {
	Address string        `envconfig:"ADDR" required:"true"`
	Timeout time.Duration `envconfig:"TIMEOUT" default:"3s"`
}

func NewConfig() (Config, error) {
	var config Config
	if err := envconfig.Process(
		"FORECAST_GRPC",
		&config,
	); err != nil {
		return Config{}, fmt.Errorf(
			"load forecast gRPC config: %w",
			err,
		)
	}

	config.Address = strings.TrimSpace(config.Address)
	if config.Address == "" {
		return Config{}, errors.New(
			"gRPC forecast address must be not empty",
		)
	}

	if config.Timeout <= 0 {
		return Config{}, errors.New(
			"gRPC request timeout must be positive",
		)
	}

	return config, nil
}

func NewConfigMust() Config {
	config, err := NewConfig()
	if err != nil {
		panic(err)
	}

	return config
}
