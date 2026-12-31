package gateway

import (
	"bytes"
	"context"
	"crypto/ecdh"
	"crypto/ed25519"
	"crypto/hpke"
	"encoding/base64"
	"errors"
	"io"
	"maps"
	"net"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/yoka-project/ohttp"
	relay "github.com/yoka-project/ohttp-relay"
	"github.com/yoka-project/ohttp/signed"
)

const png = "\x89PNG\x0D\x0A\x1A\x0A"

type chain struct {
	relay   string
	gateway string
	asked   []*http.Request
	limited string
	root    ed25519.PublicKey
}

func start(t *testing.T, pictures http.HandlerFunc) *chain {
	t.Helper()
	c := &chain{}
	origin := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		c.asked = append(c.asked, r.Clone(context.Background()))
		pictures(w, r)
	}))
	t.Cleanup(origin.Close)
	web := &http.Transport{DialContext: func(ctx context.Context, network, _ string) (net.Conn, error) {
		return (&net.Dialer{}).DialContext(ctx, network, origin.Listener.Addr().String())
	}}
	t.Cleanup(web.CloseIdleConnections)

	k, err := ohttp.NewKey(3, hpke.DHKEM(ecdh.X25519()))
	if err != nil {
		t.Fatal(err)
	}
	b, err := k.Bytes()
	if err != nil {
		t.Fatal(err)
	}
	root, private, _ := ed25519.GenerateKey(nil)
	c.root = root
	settings := map[string]string{
		"KEYS": base64.StdEncoding.EncodeToString(b), "TOKENS": "old,new", "REFUSED": "yoka.example",
		"PUBLISHED": base64.StdEncoding.EncodeToString(signed.Sign(private, time.Now().Add(time.Hour), k.Config())),
	}
	g, err := Load(func(name string) string { return settings[name] })
	if err != nil {
		t.Fatal(err)
	}
	g.Web, g.Allow = web, func(_ context.Context, host string) bool { return host != c.limited }
	behind := httptest.NewServer(g.Handler())
	t.Cleanup(behind.Close)
	y := &relay.Relay{Gateway: behind.URL, Token: "new", Web: http.DefaultTransport, Allow: func(context.Context, string) bool { return true }}
	front := httptest.NewServer(y.Handler())
	t.Cleanup(front.Close)
	c.relay, c.gateway = front.URL, behind.URL
	return c
}

func (c *chain) web(t *testing.T) *http.Client {
	t.Helper()
	r, err := http.Get(c.relay + "/keys")
	if err != nil {
		t.Fatal(err)
	}
	defer r.Body.Close()
	b, err := io.ReadAll(r.Body)
	if err != nil {
		t.Fatal(err)
	}
	configs, _, err := signed.Open(b, time.Now(), c.root)
	if err != nil || r.Header.Get("Content-Type") != signed.Type {
		t.Fatalf("%v %v", err, r.Header)
	}
	return &http.Client{Transport: &ohttp.Transport{Relay: c.relay, Config: configs[0], Web: http.DefaultTransport, Pad: 1 << 10}}
}

func pictures(w http.ResponseWriter, r *http.Request) {
	switch r.URL.Path {
	case "/a.png":
		w.Header().Set("Content-Type", "text/plain")
		w.Header().Set("Set-Cookie", "id=1")
		io.WriteString(w, png)
	case "/a.svg":
		w.Header().Set("Content-Type", "image/svg+xml; charset=utf-8")
		io.WriteString(w, "<svg/>")
	case "/most.png":
		io.WriteString(w, png+strings.Repeat("x", Most-len(png)))
	case "/page":
		w.Header().Set("Content-Type", "image/png")
		io.WriteString(w, "<html></html>")
	case "/empty":
		w.Header().Set("Content-Type", "image/svg+xml")
	case "/moved":
		http.Redirect(w, r, "//b.example/a.png", http.StatusFound)
	case "/round":
		http.Redirect(w, r, "/round", http.StatusFound)
	case "/inside":
		http.Redirect(w, r, "http://169.254.169.254/a.png", http.StatusFound)
	case "/nowhere":
		w.WriteHeader(http.StatusFound)
	case "/large":
		w.Header().Set("Content-Length", "5242881")
		io.WriteString(w, png)
	case "/error":
		w.WriteHeader(http.StatusInternalServerError)
	case "/gone":
		w.WriteHeader(http.StatusGone)
	default:
		http.NotFound(w, r)
	}
}

func TestPicture(t *testing.T) {
	c := start(t, pictures)
	c.limited = "busy.example"
	web := c.web(t)
	for at, want := range map[string]struct {
		status int
		kind   string
		size   int
	}{
		"http://a.example/a.png": {200, "image/png", 8}, "http://a.example/a.svg": {200, "image/svg+xml", 6},
		"http://a.example/most.png": {200, "image/png", Most}, "http://a.example/moved": {200, "image/png", 8},
		"http://a.example/page": {415, "", 0}, "http://a.example/empty": {415, "", 0}, "http://a.example/large": {413, "", 0},
		"http://a.example/none": {404, "", 0}, "http://a.example/gone": {404, "", 0}, "http://a.example/error": {502, "", 0},
		"http://a.example/round": {502, "", 0}, "http://a.example/nowhere": {502, "", 0}, "http://a.example/inside": {403, "", 0},
		"http://busy.example/a.png": {429, "", 0}, "http://www.yoka.example/a.png": {403, "", 0},
	} {
		r, err := web.Get(at)
		if err != nil {
			t.Errorf("%s: %v", at, err)
			continue
		}
		b, err := io.ReadAll(r.Body)
		r.Body.Close()
		if err != nil || r.StatusCode != want.status || r.Header.Get("Content-Type") != want.kind || len(b) != want.size {
			t.Errorf("%s: %s %q %d bytes %v", at, r.Status, r.Header.Get("Content-Type"), len(b), err)
		}
		if r.Header.Get("Set-Cookie") != "" {
			t.Errorf("%s: %v", at, r.Header)
		}
	}
}

func TestWhatTheServerSees(t *testing.T) {
	c := start(t, pictures)
	q, err := http.NewRequest("GET", "http://a.example/moved", nil)
	if err != nil {
		t.Fatal(err)
	}
	q.Header = http.Header{"Cookie": {"id=1"}, "User-Agent": {"Yoka"}, "X-Forwarded-For": {"192.0.2.1"}, "Accept-Language": {"zh"}}
	r, err := c.web(t).Do(q)
	if err != nil {
		t.Fatal(err)
	}
	r.Body.Close()
	if len(c.asked) != 2 || c.asked[1].Host != "b.example" {
		t.Fatalf("%v", c.asked)
	}
	for _, r := range c.asked {
		if names := slices.Sorted(maps.Keys(r.Header)); !slices.Equal(names, []string{"Accept", "Accept-Encoding", "User-Agent"}) || r.UserAgent() != "Mozilla/5.0" {
			t.Errorf("%v", r.Header)
		}
	}
}

func TestOnlyPictures(t *testing.T) {
	c := start(t, func(http.ResponseWriter, *http.Request) { t.Error("reached the server") })
	r, err := c.web(t).Post("http://a.example/a.png", "text/plain", strings.NewReader("a"))
	if err != nil || r.StatusCode != http.StatusForbidden {
		t.Errorf("%v %v", r, err)
	}
	r.Body.Close()
}

func TestTooLargeOnTheWay(t *testing.T) {
	c := start(t, func(w http.ResponseWriter, _ *http.Request) {
		io.WriteString(w, png)
		w.(http.Flusher).Flush()
		w.Write(make([]byte, Most))
	})
	r, err := c.web(t).Get("http://a.example/a.png")
	if err != nil {
		t.Fatal(err)
	}
	defer r.Body.Close()
	if _, err := io.ReadAll(r.Body); !errors.Is(err, io.ErrUnexpectedEOF) {
		t.Errorf("%v", err)
	}
}

func TestOnlyTheRelay(t *testing.T) {
	c := start(t, pictures)
	for token, want := range map[string]int{"": 404, "Bearer ": 404, "Bearer wrong": 404, "new": 404, "Bearer old": 200, "Bearer new": 200} {
		q, _ := http.NewRequest("GET", c.gateway+"/keys", nil)
		q.Header.Set("Authorization", token)
		r, err := http.DefaultClient.Do(q)
		if err != nil || r.StatusCode != want {
			t.Errorf("%q: %v %v", token, r, err)
		}
		r.Body.Close()
	}
}

func TestBrokenRequests(t *testing.T) {
	c := start(t, pictures)
	for name, body := range map[string][]byte{"nothing": nil, "unknown key": make([]byte, 100), "too large": append([]byte{3, 0, 0x20, 0, 1, 0, 1}, bytes.Repeat([]byte{1}, 20<<10)...)} {
		q, _ := http.NewRequest("POST", c.gateway, bytes.NewReader(body))
		q.Header = http.Header{"Authorization": {"Bearer new"}, "Content-Type": {ohttp.RequestType}}
		r, err := http.DefaultClient.Do(q)
		if err != nil || r.StatusCode != http.StatusBadRequest {
			t.Errorf("%s: %v %v", name, r, err)
		}
		if named := r.Header.Get("Content-Type") == "application/problem+json"; named != (name == "unknown key") {
			t.Errorf("%s: %v", name, r.Header)
		}
		r.Body.Close()
	}
}
