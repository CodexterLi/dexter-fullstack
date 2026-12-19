package bootstrap

import (
	apikeyApp "dexter-full/internal/application/apikey"
	sessionApp "dexter-full/internal/application/session"
	userApp "dexter-full/internal/application/user"
	"dexter-full/internal/config"
	"dexter-full/internal/domain/apikey"
	"dexter-full/internal/domain/passkey"
	"dexter-full/internal/domain/user"
	"dexter-full/internal/infrastructure/messaging/consumer"
	"dexter-full/internal/infrastructure/messaging/publisher"
	"dexter-full/internal/transport/http/router"
	ws "dexter-full/internal/transport/websocket"
)

// Services holds the application service layer dependencies.
type Services struct {
	// Session is the browser session service: what authenticates a signed-in user.
	Session sessionApp.Service
	User    userApp.Service
	ApiKey  apikeyApp.Service
}

// Repositories holds the repository layer dependencies.
type Repositories struct {
	User    user.Repository
	ApiKey  apikey.Repository
	Passkey passkey.Repository
}

// Dependencies is the server-wide dependency container InitializeServerApp fills.
// It lives in bootstrap so transport packages never see infrastructure types.
type Dependencies struct {
	Config           *config.Config
	Services         *Services
	Repositories     *Repositories
	Handlers         *router.Handlers
	WebSocketHub     *ws.Hub
	WebSocketHandler *ws.Handler
	NotifyConsumer   *consumer.NotifyConsumer
	NotifyPublisher  *publisher.NotifyPublisher
}
