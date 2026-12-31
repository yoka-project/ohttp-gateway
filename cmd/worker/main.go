//go:build wasip1

package main

import (
	"os"

	"github.com/yoka-project/ohttp/worker"

	gateway "github.com/yoka-project/ohttp-gateway"
)

func init() {
	g, err := gateway.Load(os.Getenv)
	if err != nil {
		panic(err)
	}
	g.Web, g.Allow = worker.Transport{}, worker.Allow
	worker.Serve(g.Handler())
}

func main() {}
