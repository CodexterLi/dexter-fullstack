package main

import (
	"flag"
	"log"

	"dexter-full/internal/bootstrap"
)

func main() {
	// Parse command-line flags
	configPath := flag.String("config", "config/config.yaml", "path to the config file")
	flag.Parse()

	// Assemble the application (internal/bootstrap/assemble.go)
	application, err := bootstrap.InitializeServerApp(*configPath)
	if err != nil {
		log.Fatalf("Failed to initialize server: %v", err)
	}

	// Run the application
	if err := application.Run(); err != nil {
		log.Fatalf("Server error: %v", err)
	}
}
