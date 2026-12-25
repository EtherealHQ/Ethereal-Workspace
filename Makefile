.PHONY: help setup dev-up dev-down check test clippy fmt backend-build frontend-dev frontend-build

help:
	@echo "Ethereal Workspace — Developer Commands"
	@echo "  make setup          - Copy .env.example to .env if missing"
	@echo "  make check          - Run cargo check across the Rust workspace"
	@echo "  make test           - Run cargo test across the Rust workspace"
	@echo "  make clippy         - Run cargo clippy with -D warnings"
	@echo "  make fmt            - Check Rust formatting"
	@echo "  make backend-build  - Build all Rust microservices"
	@echo "  make dev-up         - Start Postgres + all services via docker/podman compose"
	@echo "  make dev-down       - Stop compose stack"
	@echo "  make frontend-dev   - Start frontend dev server"
	@echo "  make frontend-build - Build frontend for production"

setup:
	@test -f .env || cp .env.example .env
	@echo "Environment ready (.env)"

check:
	cd backend && cargo check --workspace --all-targets

test:
	cd backend && cargo test --workspace

clippy:
	cd backend && cargo clippy --workspace --all-targets -- -D warnings

fmt:
	cd backend && cargo fmt --all -- --check

backend-build:
	cd backend && cargo build --workspace

dev-up:
	docker compose -f docker-compose.dev.yml up --build

dev-down:
	docker compose -f docker-compose.dev.yml down

frontend-dev:
	cd frontend && pnpm dev

frontend-build:
	cd frontend && pnpm build
