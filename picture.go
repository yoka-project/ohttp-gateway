package gateway

import (
	"bytes"
	"errors"
	"io"
	"mime"
	"net/http"
	"slices"
	"strings"
)

const (
	most  = 5 << 20
	hops  = 5
	sniff = 512
)

var declared = []string{"image/svg+xml", "image/avif", "image/heic", "image/heif", "image/jxl"}

type refusal int

func (r refusal) Error() string { return "gateway: " + http.StatusText(int(r)) }

func status(err error) int {
	if r, ok := errors.AsType[refusal](err); ok {
		return int(r)
	}
	return http.StatusBadGateway
}

func (g *gateway) fetch(r *http.Request) (*http.Response, error) {
	if r.Method != http.MethodGet || r.ContentLength != 0 {
		return nil, refusal(http.StatusForbidden)
	}
	q, err := http.NewRequestWithContext(r.Context(), http.MethodGet, r.URL.String(), nil)
	if err != nil {
		return nil, err
	}
	q.Header = http.Header{"User-Agent": {"Mozilla/5.0"}, "Accept": {"image/*"}}
	if err := g.check(q, nil); err != nil {
		return nil, err
	}
	a, err := (&http.Client{Transport: g.web, CheckRedirect: g.check}).Do(q)
	if err != nil {
		return nil, err
	}
	p, err := picture(a)
	if err != nil {
		a.Body.Close()
	}
	return p, err
}

func (g *gateway) check(q *http.Request, before []*http.Request) error {
	q.Header.Del("Referer")
	if len(before) > hops {
		return refusal(http.StatusBadGateway)
	}
	host, err := g.host(q.URL)
	if err != nil {
		return err
	}
	if !g.allow(q.Context(), host) {
		return refusal(http.StatusTooManyRequests)
	}
	return nil
}

func picture(a *http.Response) (*http.Response, error) {
	switch {
	case a.StatusCode == http.StatusNotFound, a.StatusCode == http.StatusGone:
		return nil, refusal(http.StatusNotFound)
	case a.StatusCode != http.StatusOK:
		return nil, refusal(http.StatusBadGateway)
	case a.ContentLength > most:
		return nil, refusal(http.StatusRequestEntityTooLarge)
	}
	start, err := io.ReadAll(io.LimitReader(a.Body, sniff))
	if err != nil {
		return nil, err
	}
	kind := http.DetectContentType(start)
	if !strings.HasPrefix(kind, "image/") {
		kind, _, _ = mime.ParseMediaType(a.Header.Get("Content-Type"))
		if len(start) == 0 || !slices.Contains(declared, kind) {
			return nil, refusal(http.StatusUnsupportedMediaType)
		}
	}
	whole := struct {
		io.Reader
		io.Closer
	}{io.MultiReader(bytes.NewReader(start), a.Body), a.Body}
	return &http.Response{StatusCode: http.StatusOK, Header: http.Header{"Content-Type": {kind}}, Body: http.MaxBytesReader(nil, whole, most)}, nil
}
