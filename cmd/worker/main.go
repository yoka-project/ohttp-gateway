//go:build wasip1

package main

import (
	"os"

	"github.com/yoka-project/ohttp/worker"

	gateway "github.com/yoka-project/ohttp-gateway"
)

func init() {
	h, err := gateway.New(os.Getenv, worker.Transport{}, worker.Allow)
	if err != nil {
		panic(err)
	}
	worker.Serve(h)
}

func main() {}
