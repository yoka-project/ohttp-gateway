package main

import (
	"log"
	"os"
	"time"

	"github.com/yoka-project/ohttp/server"

	gateway "github.com/yoka-project/ohttp-gateway"
)

func main() {
	log.SetFlags(0)
	if err := run(os.Args[1:]); err != nil {
		log.Fatal(err)
	}
}

func run(args []string) error {
	if len(args) == 2 {
		switch args[0] {
		case "rotate":
			return folder(args[1]).rotate()
		case "retire":
			return folder(args[1]).retire()
		}
	}
	s := server.Service{Name: "ohttp-gateway", New: gateway.New, Web: server.PublicWeb(), Allow: server.Limit(600, time.Minute)}
	return s.Run(args)
}
