package gateway

import (
	"crypto/ecdh"
	"crypto/hpke"
	"encoding/base64"
	"maps"
	"strings"
	"testing"

	"github.com/yoka-project/ohttp"
)

func TestLoad(t *testing.T) {
	text := base64.StdEncoding.EncodeToString
	k, err := ohttp.NewKey(1, hpke.DHKEM(ecdh.X25519()))
	if err != nil {
		t.Fatal(err)
	}
	other, err := ohttp.NewKey(2, hpke.DHKEM(ecdh.X25519()))
	if err != nil {
		t.Fatal(err)
	}
	b, _ := k.Bytes()
	good := map[string]string{"KEYS": text(b), "TOKENS": "a", "PUBLISHED": text(ohttp.AppendConfig(nil, k.Config()))}
	for name, c := range map[string]struct{ change, to, want string }{
		"good": {}, "no tokens": {"TOKENS", "", "TOKENS"}, "no keys": {"KEYS", "", "none of KEYS"},
		"key text": {"KEYS", "secret!", "number 1"}, "key bytes": {"KEYS", text([]byte("secret")), "number 1"},
		"published text": {"PUBLISHED", "?", "PUBLISHED"}, "another key": {"PUBLISHED", text(ohttp.AppendConfig(nil, other.Config())), "none of KEYS"},
	} {
		settings := maps.Clone(good)
		if c.change != "" {
			settings[c.change] = c.to
		}
		_, err := Load(func(name string) string { return settings[name] })
		if (err == nil) != (c.want == "") || err != nil && (!strings.Contains(err.Error(), c.want) || strings.Contains(err.Error(), "secret")) {
			t.Errorf("%s: %v", name, err)
		}
	}
}
