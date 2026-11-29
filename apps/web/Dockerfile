# Stage 1: Build the Angular 22 production bundle
FROM node:26-alpine AS frontend-builder
WORKDIR /frontend

COPY frontend/package*.json ./
RUN npm ci

COPY frontend/ ./
RUN npx ng build --configuration production --base-href ./

# Stage 2: Build the Rust Axum release binary
FROM rust:1-bookworm AS backend-builder
WORKDIR /app

COPY Cargo.toml Cargo.lock ./
COPY migrations ./migrations
COPY src ./src
RUN cargo build --release

# Stage 3: Minimal non-root runtime image
FROM debian:bookworm-slim
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates curl \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --create-home --shell /usr/sbin/nologin appuser

WORKDIR /app
COPY --from=backend-builder /app/target/release/devops-rpi-web /app/devops-rpi-web
COPY --from=frontend-builder /frontend/dist/frontend/browser /app/static

USER appuser
ENV STATIC_DIR=/app/static
EXPOSE 8000

HEALTHCHECK --interval=15s --timeout=3s --start-period=5s --retries=3 \
  CMD curl -fsS http://127.0.0.1:8000/health || exit 1

CMD ["/app/devops-rpi-web"]
