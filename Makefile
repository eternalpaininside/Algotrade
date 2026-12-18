include .env
export

# Variables
export PROJECT_ROOT=${shell pwd}

FRONT_DIR := frontend
FRONT_PORT := 5173
FRONT_HOST := 127.0.0.1

# PHONIES
.PHONY: env-up env-down env-cleanup
.PHONY: env-port-forward env-port-close
.PHONY: migrate-create migrate-init migrate-action
.PHONY: migrate-up migrate-down
.PHONY: algotrade-build-go algotrade-build-cpp
.PHONY: algotrade-build
.PHONY: algotrade-open-front algotrade-run
.PHONY: run stop

# Defines
define algotrade_cleanup
cleanup() { \
	if [ -n "$$go_pid" ]; then \
		kill -TERM "$$go_pid" 2>/dev/null || true; \
		wait "$$go_pid" 2>/dev/null || true; \
	fi; \
	if [ -n "$$front_pid" ]; then \
		kill -TERM "$$front_pid" 2>/dev/null || true; \
		wait "$$front_pid" 2>/dev/null || true; \
	fi; \
	kill -TERM "$$grpc_pid" 2>/dev/null || true; \
	wait "$$grpc_pid" 2>/dev/null || true; \
}
endef

# Targets
env-up:
	@docker compose up -d algotrade-postgres

env-down:
	@docker compose down algotrade-postgres

env-cleanup:
	@read -p "clean all environment volumes[y/N]: " ans; \
	if [ "$$ans" = "y" ]; then \
	  docker compose down port-forwarder algotrade-postgres && \
	  rm -rf out/pgdata && \
	  echo "environment files was cleaned up"; \
	else \
	  echo "cleaning was canceled"; \
	fi

env-port-forward:
	@docker compose up -d port-forwarder

env-port-close:
	@docker compose down port-forwarder

migrate-create:
	@if [ -z "$(seq)" ]; then \
  		echo "not found parameter: seq. Example: make migrate-create seq=init"; \
  		exit 1; \
  	fi; \
	docker compose run --rm algotrade-postgres-migrate \
		create \
		-ext sql \
		-dir /migrations \
		-seq "$(seq)";

migrate-init:
	@make migrate-create seq=init

migrate-action:
	@if [ -z "$(action)" ]; then \
  		echo "not found action. Example: make migrate-action action="; \
  		exit 1; \
  	fi; \
	docker compose run --rm algotrade-postgres-migrate \
    		-path /migrations \
    		-database postgres://${POSTGRES_USER}:${POSTGRES_PASSWORD}@algotrade-postgres:5432/${POSTGRES_DB}?sslmode=disable \
    		"$(action)";

migrate-up:
	@make migrate-action action=up

migrate-down:
	@make migrate-action action=down

algotrade-build-go:
	@mkdir -p build/release; \
	go build -trimpath -ldflags="-s -w" \
		-o build/release/algotrade ./backend/cmd/;


algotrade-build-cpp:
	@cmake -S compute -B build/release/compute \
		-DCMAKE_BUILD_TYPE=Release \
		-DCMAKE_CXX_FLAGS_RELEASE="-O3 -DNDEBUG" && \
	cmake --build build/release/compute \
		--target grpc_server --parallel 2;

algotrade-build: algotrade-build-go algotrade-build-cpp

./$(FRONT_DIR)/node_modules/.bin/vite $(FRONT_DIR) \
		--host $(FRONT_HOST) --port $(FRONT_PORT) --strictPort;


algotrade-run:
	@set -e; \
		if [ ! -x build/release/algotrade ] || \
		[ ! -x build/release/compute/grpc_server ]; then \
			$(MAKE) -j2 algotrade-build; \
		fi; \
	: "$${FORECAST_GRPC_ADDR:?Insert FORECAST_GRPC_ADDR in .env}"; \
	test -x $(FRONT_DIR)/node_modules/.bin/vite || { \
		echo "Install frontend dependencies"; \
		exit 1; \
	}; \
	export LOGGER_FOLDER=${PROJECT_ROOT}/out/logs && \
	export POSTGRES_HOST=localhost; \
	./build/release/compute/grpc_server "$$FORECAST_GRPC_ADDR" & \
	grpc_pid=$$!; go_pid=; front_pid=; \
	$(algotrade_cleanup); \
	trap cleanup EXIT; \
	trap 'exit 130' INT; \
	trap 'exit 143' TERM; \
	./build/release/algotrade & \
	go_pid=$$!; \
	./$(FRONT_DIR)/node_modules/.bin/vite $(FRONT_DIR) \
		--host $(FRONT_HOST) --port $(FRONT_PORT) --strictPort & \
	front_pid=$$!; \
	wait "$$go_pid";

run:
	@set -e; \
	$(MAKE) env-up; \
	$(MAKE) env-port-forward; \
	$(MAKE) algotrade-run;

stop:
	@set -e; \
	$(MAKE) env-port-close; \
	$(MAKE) env-down;
