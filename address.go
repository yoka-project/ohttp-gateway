package gateway

import (
	"net/http"
	"net/url"
	"regexp"
	"slices"
	"strings"
)

var (
	public  = regexp.MustCompile(`^([a-z0-9_]([a-z0-9_-]*[a-z0-9_])?\.)+[a-z]([a-z0-9-]*[a-z0-9])?$`)
	private = []string{"internal", "local", "localhost"}
	ports   = map[string]string{"http": "80", "https": "443"}
)

func (g *gateway) host(u *url.URL) (string, error) {
	host := strings.TrimSuffix(strings.ToLower(u.Hostname()), ".")
	port, known := ports[u.Scheme]
	if !known || u.Port() != "" && u.Port() != port || u.User != nil || !public.MatchString(host) {
		return "", refusal(http.StatusForbidden)
	}
	for _, domain := range slices.Concat(private, g.refused) {
		if host == domain || strings.HasSuffix(host, "."+domain) {
			return "", refusal(http.StatusForbidden)
		}
	}
	return host, nil
}
