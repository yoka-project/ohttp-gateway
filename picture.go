package gateway

import (
	"bytes"
	"context"
	"errors"
	"io"
	"mime"
	"net/http"
	"net/url"
	"slices"
	"strings"
)

const (
	Most  = 5 << 20
	hops  = 5
	sniff = 512
)

var (
	errLarge = errors.New("gateway: the picture is too large")
	unknown  = []string{"image/svg+xml", "image/avif", "image/heic", "image/heif", "image/jxl"}
)

func (g *Gateway) picture(r *http.Request) *http.Response {
	if r.Method != http.MethodGet || r.ContentLength != 0 {
		return status(http.StatusForbidden)
	}
	u := r.URL
	for range hops + 1 {
		host, ok := g.allowed(u)
		if !ok {
			return status(http.StatusForbidden)
		}
		if !g.Allow(r.Context(), host) {
			return status(http.StatusTooManyRequests)
		}
		a, err := g.ask(r.Context(), u)
		if err != nil {
			return status(http.StatusBadGateway)
		}
		if a.StatusCode/100 != 3 {
			return judge(a)
		}
		a.Body.Close()
		if u, err = u.Parse(a.Header.Get("Location")); err != nil {
			return status(http.StatusBadGateway)
		}
	}
	return status(http.StatusBadGateway)
}

func (g *Gateway) ask(ctx context.Context, u *url.URL) (*http.Response, error) {
	q, err := http.NewRequestWithContext(ctx, http.MethodGet, u.String(), nil)
	if err != nil {
		return nil, err
	}
	q.Header = http.Header{"User-Agent": {"Mozilla/5.0"}, "Accept": {"image/*"}}
	return g.Web.RoundTrip(q)
}

func judge(a *http.Response) *http.Response {
	refuse := func(code int) *http.Response {
		a.Body.Close()
		return status(code)
	}
	switch a.StatusCode {
	case http.StatusOK:
	case http.StatusNotFound, http.StatusGone:
		return refuse(http.StatusNotFound)
	default:
		return refuse(http.StatusBadGateway)
	}
	if a.ContentLength > Most {
		return refuse(http.StatusRequestEntityTooLarge)
	}
	first := make([]byte, sniff)
	n, err := io.ReadFull(a.Body, first)
	if err != nil && err != io.EOF && err != io.ErrUnexpectedEOF {
		return refuse(http.StatusBadGateway)
	}
	kind := kind(first[:n], a.Header.Get("Content-Type"))
	if kind == "" {
		return refuse(http.StatusUnsupportedMediaType)
	}
	whole := io.MultiReader(bytes.NewReader(first[:n]), a.Body)
	return &http.Response{StatusCode: http.StatusOK, Header: http.Header{"Content-Type": {kind}}, Body: &limited{whole, a.Body, Most}}
}

func kind(first []byte, said string) string {
	if found := http.DetectContentType(first); strings.HasPrefix(found, "image/") {
		return found
	}
	if said, _, _ = mime.ParseMediaType(said); len(first) > 0 && slices.Contains(unknown, said) {
		return said
	}
	return ""
}

func status(code int) *http.Response { return &http.Response{StatusCode: code, Body: http.NoBody} }

type limited struct {
	r io.Reader
	io.Closer
	left int
}

func (l *limited) Read(p []byte) (int, error) {
	n, err := l.r.Read(p)
	if l.left -= n; l.left < 0 {
		return 0, errLarge
	}
	return n, err
}
