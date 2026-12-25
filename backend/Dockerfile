# Multi-stage Dockerfile for Ethereal Workspace Rust Microservices
FROM rust:1.85-slim-bookworm AS builder

ARG SERVICE_NAME
WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends pkg-config libssl-dev ca-certificates && rm -rf /var/lib/apt/lists/*

COPY Cargo.toml Cargo.lock* ./
COPY crates ./crates
COPY services ./services

RUN cargo build --release --bin ${SERVICE_NAME}

FROM debian:bookworm-slim AS runtime
ARG SERVICE_NAME

RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY --from=builder /app/target/release/${SERVICE_NAME} /usr/local/bin/service

ENV RUST_LOG=info
CMD ["/usr/local/bin/service"]
