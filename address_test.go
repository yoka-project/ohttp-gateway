package gateway

import (
	"net/url"
	"testing"
)

func TestAllowed(t *testing.T) {
	g := &Gateway{Refused: []string{"yoka.example"}}
	for at, want := range map[string]bool{
		"https://a.example/x": true, "http://a.example/": true, "https://a.example:443/": true, "http://a.example:80/": true,
		"https://A.Example./": true, "https://my_images.a.example/": true, "https://xn--bcher-kva.example/": true, "https://notyoka.example/": true,
		"https://a.example:8443/": false, "http://a.example:443/": false, "ftp://a.example/": false, "//a.example/": false,
		"https://me@a.example/": false, "https://localhost/": false, "https://intranet/": false, "https://a.localhost/": false,
		"https://printer.local/": false, "http://metadata.google.internal/": false,
		"https://127.0.0.1/": false, "https://127.1/": false, "https://2130706433/": false, "https://0x7f.0.0.0x1/": false, "https://0x7f.1/": false,
		"https://1.2.3.4./": false, "https://[::1]/": false, "https://[::ffff:127.0.0.1]/": false,
		"https://yoka.example/": false, "https://images.YOKA.example./": false, "https://a..example/": false, "https://-a.example/": false,
		"https://a.example%00.b.example/": false, "https://bücher.example/": false,
	} {
		u, err := url.Parse(at)
		if err != nil {
			if want {
				t.Errorf("%s: %v", at, err)
			}
			continue
		}
		if _, ok := g.allowed(u); ok != want {
			t.Errorf("%s: %v", at, ok)
		}
	}
}
