package main

import (
	"flag"
	"log"

	"dexter-full/internal/bootstrap"
)

// Worker runs scheduled jobs. It shares business code with the server in-process.
func main() {
	// Parse command-line flags
	configPath := flag.String("config", "config/config.worker.yaml", "path to the config file")
	flag.Parse()

	// Assemble the application (internal/bootstrap/assemble.go)
	application, err := bootstrap.InitializeWorkerApp(*configPath)
	if err != nil {
		log.Fatalf("Failed to initialize worker: %v", err)
	}

	// Run the application
	if err := application.Run(); err != nil {
		log.Fatalf("Worker error: %v", err)
	}
}
