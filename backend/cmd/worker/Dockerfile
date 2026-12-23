# worker (scheduled jobs) image. Build context is backend/:
#   docker build -f backend/cmd/worker/Dockerfile backend

# Build stage
FROM golang:1.27-alpine AS builder

WORKDIR /build

# Single module: download dependencies first so code edits keep this layer cached.
COPY go.mod go.sum ./
RUN go mod download

# Copy only what the binary needs; config, docs, deploy and migrations stay out of the image.
COPY cmd ./cmd
COPY internal ./internal
COPY pkg ./pkg

# Build
RUN CGO_ENABLED=0 GOOS=linux go build -o worker ./cmd/worker/

# Runtime stage
FROM alpine:3.24

WORKDIR /app

# Install CA certificates and timezone data
RUN apk --no-cache add ca-certificates tzdata

# Copy the binary from builder
COPY --from=builder /build/worker .

# Create config directory (deploy/worker/config.yaml is mounted here via docker-compose volumes)
RUN mkdir -p ./config

CMD ["./worker", "-config", "config/config.yaml"]
