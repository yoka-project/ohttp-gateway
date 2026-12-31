package gateway

import (
	"bytes"
	"encoding/base64"
	"errors"
	"fmt"
	"strings"

	"github.com/yoka-project/ohttp"
)

func Load(setting func(string) string) (*Gateway, error) {
	g := &Gateway{Tokens: list(setting("TOKENS")), Refused: list(setting("REFUSED"))}
	if len(g.Tokens) == 0 {
		return nil, errors.New("gateway: TOKENS is empty")
	}
	for i, text := range list(setting("KEYS")) {
		b, err := base64.StdEncoding.DecodeString(text)
		if err != nil {
			return nil, fmt.Errorf("gateway: KEYS: number %d is not base64", i+1)
		}
		k, err := ohttp.ParseKey(b)
		if err != nil {
			return nil, fmt.Errorf("gateway: KEYS: number %d: %w", i+1, err)
		}
		g.Keys = append(g.Keys, k)
	}
	var err error
	if g.Published, err = base64.StdEncoding.DecodeString(setting("PUBLISHED")); err != nil {
		return nil, errors.New("gateway: PUBLISHED is not base64")
	}
	for _, k := range g.Keys {
		if bytes.Contains(g.Published, ohttp.AppendConfig(nil, k.Config())) {
			return g, nil
		}
	}
	return nil, errors.New("gateway: PUBLISHED names none of KEYS")
}

func list(s string) []string {
	return strings.FieldsFunc(s, func(r rune) bool { return r == ',' || r == ' ' || r == '\n' })
}
