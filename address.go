package gateway

import (
	"net/url"
	"regexp"
	"slices"
	"strings"
)

var (
	hostname = regexp.MustCompile(`^([a-z0-9_]([a-z0-9_-]*[a-z0-9_])?\.)+[a-z]([a-z0-9-]*[a-z0-9])?$`)
	private  = []string{"internal", "local", "localhost"}
)

func (g *Gateway) allowed(u *url.URL) (host string, ok bool) {
	host = strings.TrimSuffix(strings.ToLower(u.Hostname()), ".")
	if u.User != nil || !hostname.MatchString(host) || under(host, private) || under(host, g.Refused) {
		return "", false
	}
	switch u.Scheme {
	case "http":
		return host, u.Port() == "" || u.Port() == "80"
	case "https":
		return host, u.Port() == "" || u.Port() == "443"
	}
	return "", false
}

func under(host string, domains []string) bool {
	return slices.ContainsFunc(domains, func(d string) bool { return host == d || strings.HasSuffix(host, "."+d) })
}
