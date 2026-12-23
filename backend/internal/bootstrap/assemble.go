package bootstrap

import (
	"context"

	apikeyApp "dexter-full/internal/application/apikey"
	userApp "dexter-full/internal/application/user"
	"dexter-full/internal/blockchain"
	"dexter-full/internal/infrastructure/messaging"
	"dexter-full/internal/infrastructure/messaging/consumer"
	"dexter-full/internal/infrastructure/messaging/publisher"
	"dexter-full/internal/infrastructure/persistence/postgres"
	"dexter-full/internal/infrastructure/persistence/redisstore"
	"dexter-full/internal/transport/http/handler"
	"dexter-full/internal/transport/http/middleware"
	"dexter-full/internal/transport/http/router"
	ws "dexter-full/internal/transport/websocket"
	"dexter-full/pkg/infra/database"
	"dexter-full/pkg/infra/stream"
)

// This file is the one place where the components of each binary meet their
// dependencies. The wiring is written by hand, in the order things depend on
// each other. To add a component, call its constructor in the binary that
// needs it, after what it needs, and pass it to what needs it; the compiler
// checks the rest.
//
// A constructor that is one call is called right here. Only what takes more
// (reading settings, validating them, building several things) is a Provide
// function, in the file of its subsystem: auth.go, oauth.go, tokens.go,
// telemetry.go; what every binary connects to is in lifecycle.go.
//
// The business code (repositories, services) is plain in-process code: a
// binary that needs it builds it here instead of calling another binary over
// the network.

// InitializeServerApp assembles the HTTP API binary (cmd/server).
func InitializeServerApp(configPath string) (_ *ServerApp, err error) {
	// 1. Configuration, telemetry and infrastructure.
	base, err := connect(configPath, "server")
	if err != nil {
		return nil, err
	}
	defer func() {
		if err != nil {
			base.close()
		}
	}()
	cfg, db, redis := base.cfg, base.db, base.redis

	// 2. Repositories and stores.
	repositories := &Repositories{
		User:    postgres.NewUserRepository(db.GetPool()),
		ApiKey:  postgres.NewApiKeyRepository(db.GetPool()),
		Passkey: postgres.NewPasskeyRepository(db.GetPool()),
	}
	stores := AuthStores{
		Sessions:   redisstore.NewSessionStore(redis.GetClient()),
		Challenges: redisstore.NewChallengeStore(redis.GetClient()),
	}

	// 3. Application services. The session service is where every way of
	// signing in ends; the signer and the verifier are shared by everything
	// that issues or accepts tokens.
	signer, err := ProvideTokenSigner(cfg)
	if err != nil {
		return nil, err
	}
	verifier, err := ProvideTokenVerifier(cfg, signer)
	if err != nil {
		return nil, err
	}
	sessions, err := ProvideSessionService(repositories.User, cfg, signer, verifier, stores)
	if err != nil {
		return nil, err
	}
	services := &Services{
		Session: sessions,
		User:    userApp.NewService(repositories.User, redis),
		ApiKey:  apikeyApp.NewService(repositories.ApiKey),
	}
	walletLogin, err := ProvideWalletUseCase(repositories.User, services.User, cfg, stores, sessions)
	if err != nil {
		return nil, err
	}
	passkeys, err := ProvidePasskeyUseCase(repositories.User, services.User, repositories.Passkey, cfg, stores, sessions)
	if err != nil {
		return nil, err
	}
	oauth, err := ProvideOAuthUseCase(cfg, repositories.User, signer, verifier, stores, redis)
	if err != nil {
		return nil, err
	}

	// 4. Transport: handlers, WebSocket.
	cookies := handler.NewAuthCookies(&cfg.Cookie)
	handlers := &router.Handlers{
		Health:  ProvideHealthHandler(db, redis),
		Auth:    handler.NewAuthHandler(walletLogin, sessions, cookies),
		User:    handler.NewUserHandler(services.User),
		ApiKey:  handler.NewApiKeyHandler(services.ApiKey),
		Passkey: handler.NewPasskeyHandler(passkeys, cookies),
		JWKS:    handler.NewJWKSHandler(verifier),
		// +scaffold:handlers (make new-domain builds the handler of a new domain above this line)
	}
	hub := ws.NewHub()
	wsHandler := ws.NewHandler(hub)

	// 5. Router. The middleware is assembled here so that the router package
	// does not need to reference application services.
	engine := router.Setup(&router.Dependencies{
		Config:           cfg,
		Handlers:         handlers,
		AuthMiddleware:   middleware.Auth(sessions.Authenticate),
		WebSocketHandler: wsHandler,
		RateLimiter:      redisstore.NewRateLimiter(redis.GetClient()),
		MCP:              ProvideMCPEndpoint(cfg, services, repositories.User, oauth),
	})

	// 6. The application.
	return NewServerApp(cfg, base.shutdownTelemetry, db, redis, &Dependencies{
		Config:           cfg,
		Services:         services,
		Repositories:     repositories,
		Handlers:         handlers,
		WebSocketHub:     hub,
		WebSocketHandler: wsHandler,
		NotifyConsumer:   ProvideNotifyConsumer(redis),
		NotifyPublisher:  ProvideNotifyPublisher(redis),
	}, engine), nil
}

// InitializeWorkerApp assembles the scheduled-job binary (cmd/worker).
func InitializeWorkerApp(configPath string) (*WorkerApp, error) {
	base, err := connect(configPath, "worker")
	if err != nil {
		return nil, err
	}
	return NewWorkerApp(base.cfg, base.shutdownTelemetry, base.db, base.redis, ProvideScheduler()), nil
}

// InitializeListenerApp assembles the on-chain listener binary (cmd/listener).
func InitializeListenerApp(configPath string) (*ListenerApp, error) {
	base, err := connect(configPath, "listener")
	if err != nil {
		return nil, err
	}
	listener := blockchain.NewListener(base.cfg.Blockchain)
	return NewListenerApp(base.cfg, base.shutdownTelemetry, base.db, base.redis, listener), nil
}

// ProvideHealthHandler provides the health handler with database and Redis
// probes. A new dependency the server cannot work without gets a probe here.
func ProvideHealthHandler(db *database.PostgresDB, redis *database.RedisClient) *handler.HealthHandler {
	return handler.NewHealthHandler(map[string]handler.HealthCheck{
		"db": db.GetPool().Ping,
		"redis": func(ctx context.Context) error {
			return redis.GetClient().Ping(ctx).Err()
		},
	})
}

// ProvideNotifyPublisher provides the notification publisher. Any binary may
// publish; the server consumes and pushes over WebSocket.
func ProvideNotifyPublisher(redis *database.RedisClient) *publisher.NotifyPublisher {
	pub := stream.NewPublisher(redis.GetClient())
	return publisher.NewNotifyPublisher(pub, messaging.StreamUserNotification)
}

// ProvideNotifyConsumer provides the notification consumer.
func ProvideNotifyConsumer(redis *database.RedisClient) *consumer.NotifyConsumer {
	client := stream.NewClient(redis.GetClient())
	return consumer.NewNotifyConsumer(
		client, "user-ws-consumer", messaging.StreamUserNotification, messaging.GroupUserWorkers,
	)
}
