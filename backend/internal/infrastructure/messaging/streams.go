package messaging

// Redis Stream names and consumer groups used by this project. Every producer
// and consumer must reference these constants instead of string literals.
//
// Naming: streams are {domain}:{module}:{action}; consumer groups are
// {domain}-workers or {domain}-{module}-workers.
const (
	// StreamUserNotification carries per-user notifications published by any
	// binary and pushed to WebSocket clients by the server.
	StreamUserNotification = "user:notification:events"

	// GroupUserWorkers is the server's consumer group for StreamUserNotification.
	GroupUserWorkers = "user-workers"
)
