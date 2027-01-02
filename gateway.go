package gateway

import (
	"bytes"
	"context"
	"crypto/subtle"
	"encoding/base64"
	"errors"
	"fmt"
	"net/http"
	"slices"
	"strings"

	"github.com/yoka-project/ohttp"
	"github.com/yoka-project/ohttp/signed"
)

const (
	mostRequest = 16 << 10
	pad         = 32 << 10
)

type gateway struct {
	ohttp.Gateway
	published []byte
	tokens    []string
	refused   []string
	web       http.RoundTripper
	allow     func(ctx context.Context, key string) bool
}

func New(setting func(string) string, web http.RoundTripper, allow func(ctx context.Context, key string) bool) (http.Handler, error) {
	g := &gateway{Gateway: ohttp.Gateway{Pad: pad}, tokens: list(setting("TOKENS")), refused: list(strings.ToLower(setting("REFUSED"))), web: web, allow: allow}
	if len(g.tokens) == 0 {
		return nil, errors.New("gateway: TOKENS is empty")
	}
	for i, text := range list(setting("KEYS")) {
		var k ohttp.Key
		if err := k.UnmarshalText([]byte(text)); err != nil {
			return nil, fmt.Errorf("gateway: KEYS: number %d: %w", i+1, err)
		}
		g.Keys = append(g.Keys, k)
	}
	var err error
	if g.published, err = base64.StdEncoding.DecodeString(setting("PUBLISHED")); err != nil {
		return nil, errors.New("gateway: PUBLISHED is not base64")
	}
	if !slices.ContainsFunc(g.Keys, func(k ohttp.Key) bool { return bytes.Contains(g.published, ohttp.AppendConfig(nil, k.Config())) }) {
		return nil, errors.New("gateway: PUBLISHED names none of KEYS")
	}
	m := http.NewServeMux()
	m.HandleFunc("POST /{$}", g.exchange)
	m.HandleFunc("GET /keys", g.keys)
	return g.relayed(m), nil
}

func list(s string) []string {
	return strings.FieldsFunc(s, func(r rune) bool { return r == ',' || r == ' ' || r == '\n' })
}

func (g *gateway) relayed(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		said := []byte(r.Header.Get("Authorization"))
		if !slices.ContainsFunc(g.tokens, func(t string) bool { return subtle.ConstantTimeCompare([]byte("Bearer "+t), said) == 1 }) {
			w.WriteHeader(http.StatusNotFound)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func (g *gateway) keys(w http.ResponseWriter, _ *http.Request) {
	w.Header().Set("Content-Type", signed.Type)
	w.Write(g.published)
}

func (g *gateway) exchange(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, mostRequest)
	inner, reply, err := g.Open(r)
	if err != nil {
		ohttp.Refuse(w, err)
		return
	}
	a, err := g.fetch(inner)
	if err != nil {
		a = &http.Response{StatusCode: status(err), Body: http.NoBody}
	}
	defer a.Body.Close()
	if err := reply.Send(w, a); err != nil {
		panic(http.ErrAbortHandler)
	}
}
