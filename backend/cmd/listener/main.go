package main

import (
	"flag"
	"log"

	"dexter-full/internal/bootstrap"
)

// Listener follows on-chain events and dispatches them to application services in-process.
func main() {
	// Parse command-line flags
	configPath := flag.String("config", "config/config.listener.yaml", "path to the config file")
	flag.Parse()

	// Assemble the application (internal/bootstrap/assemble.go)
	application, err := bootstrap.InitializeListenerApp(*configPath)
	if err != nil {
		log.Fatalf("Failed to initialize listener: %v", err)
	}

	// Run the application
	if err := application.Run(); err != nil {
		log.Fatalf("Listener error: %v", err)
	}
}
