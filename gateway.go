package gateway

import (
	"context"
	"crypto/subtle"
	"net/http"
	"strings"

	"github.com/yoka-project/ohttp"
	"github.com/yoka-project/ohttp/signed"
)

const (
	mostRequest = 16 << 10
	pad         = 32 << 10
)

type Gateway struct {
	Keys      []ohttp.Key
	Published []byte
	Tokens    []string
	Refused   []string
	Web       http.RoundTripper
	Allow     func(ctx context.Context, key string) bool
}

func (g *Gateway) Handler() http.Handler {
	m := http.NewServeMux()
	m.HandleFunc("POST /{$}", g.exchange)
	m.HandleFunc("GET /keys", g.keys)
	return g.only(m)
}

func (g *Gateway) only(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		said, ok := strings.CutPrefix(r.Header.Get("Authorization"), "Bearer ")
		if !ok || !g.known(said) {
			w.WriteHeader(http.StatusNotFound)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func (g *Gateway) known(token string) bool {
	found := 0
	for _, t := range g.Tokens {
		found |= subtle.ConstantTimeCompare([]byte(t), []byte(token))
	}
	return found == 1
}

func (g *Gateway) keys(w http.ResponseWriter, _ *http.Request) {
	w.Header().Set("Content-Type", signed.Type)
	w.Write(g.Published)
}

func (g *Gateway) exchange(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, mostRequest)
	inner, reply, err := ohttp.Gateway{Keys: g.Keys, Pad: pad}.Open(r)
	if err != nil {
		ohttp.Refuse(w, err)
		return
	}
	a := g.picture(inner)
	defer a.Body.Close()
	if err := reply.Send(w, a); err != nil {
		panic(http.ErrAbortHandler)
	}
}
