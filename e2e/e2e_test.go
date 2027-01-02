//go:build e2e

package e2e

import (
	"bufio"
	"bytes"
	"crypto/ecdh"
	"crypto/ed25519"
	"crypto/hpke"
	"encoding/base64"
	"encoding/json"
	"io"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"slices"
	"strconv"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/yoka-project/ohttp"
	"github.com/yoka-project/ohttp/signed"
)

type workers struct {
	at  string
	in  io.Writer
	out *bufio.Reader
}

type seen struct {
	Host     string   `json:"host"`
	Pathname string   `json:"pathname"`
	Headers  []string `json:"headers"`
}

func run(t *testing.T, dir string, name string, args ...string) string {
	t.Helper()
	c := exec.Command(name, args...)
	c.Dir = dir
	c.Stderr = os.Stderr
	out, err := c.Output()
	if err != nil {
		t.Fatalf("%s %v: %v", name, args, err)
	}
	return strings.TrimSpace(string(out))
}

func start(t *testing.T) (*workers, *http.Client) {
	t.Helper()
	folder := t.TempDir()

	gatewayRoot, err := filepath.Abs("..")
	if err != nil {
		t.Fatal(err)
	}
	relayRoot := os.Getenv("RELAY_DIR")
	if relayRoot == "" {
		relayRoot = run(t, gatewayRoot, "go", "list", "-m", "-f", "{{.Dir}}", "github.com/yoka-project/ohttp-relay")
	}

	for name, repoRoot := range map[string]string{"relay": relayRoot, "gateway": gatewayRoot} {
		tsDir := filepath.Join(repoRoot, "ts")
		run(t, tsDir, "npm", "run", "build")
		bundle, err := os.ReadFile(filepath.Join(tsDir, "dist", "cloudflare", "index.js"))
		if err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(filepath.Join(folder, name+".mjs"), bundle, 0o600); err != nil {
			t.Fatal(err)
		}
	}

	k, err := ohttp.NewKey(1, hpke.DHKEM(ecdh.X25519()))
	if err != nil {
		t.Fatal(err)
	}
	key, err := k.MarshalText()
	if err != nil {
		t.Fatal(err)
	}
	root, private, _ := ed25519.GenerateKey(nil)
	text := base64.StdEncoding.EncodeToString
	settings, err := json.Marshal(map[string]map[string]string{
		"relay":   {"GATEWAY": "https://gateway.example", "TOKEN": "token"},
		"gateway": {"KEYS": string(key), "PUBLISHED": text(signed.Sign(private, time.Now().Add(time.Hour), k.Config())), "TOKENS": "token", "REFUSED": "yoka.example"},
	})
	if err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(folder, "settings.json"), settings, 0o600); err != nil {
		t.Fatal(err)
	}

	c := exec.Command("node", "workers.mjs", folder)
	c.Stderr = os.Stderr
	in, _ := c.StdinPipe()
	out, _ := c.StdoutPipe()
	if err := c.Start(); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { in.Close(); c.Wait() })
	w := &workers{in: in, out: bufio.NewReader(out)}
	w.at = strings.TrimSuffix(w.line(t), "/")

	r, err := http.Get(w.at + "/keys")
	if err != nil {
		t.Fatal(err)
	}
	defer r.Body.Close()
	published, err := io.ReadAll(r.Body)
	if err != nil {
		t.Fatal(err)
	}
	configs, _, err := signed.Open(published, time.Now(), root)
	if err != nil {
		t.Fatalf("%s: %v", r.Status, err)
	}
	return w, &http.Client{Transport: &ohttp.Transport{Relay: w.at, Config: configs[0], Web: &http.Transport{MaxIdleConnsPerHost: 64}, Pad: 1 << 10}}
}

func (w *workers) line(t *testing.T) string {
	t.Helper()
	s, err := w.out.ReadString('\n')
	if err != nil {
		t.Fatal(err)
	}
	return strings.TrimSpace(s)
}

func (w *workers) tell(t *testing.T, command string) string {
	t.Helper()
	if _, err := io.WriteString(w.in, command+"\n"); err != nil {
		t.Fatal(err)
	}
	return w.line(t)
}

func picture(size int) []byte {
	b := bytes.Repeat([]byte("yoka"), size/4+1)[:size]
	copy(b, "\x89PNG\r\n\x1a\n")
	return b
}

func get(web *http.Client, host string, size int) string {
	r, err := web.Get("https://" + host + "/" + strconv.Itoa(size))
	if err != nil {
		return err.Error()
	}
	defer r.Body.Close()
	b, err := io.ReadAll(r.Body)
	switch {
	case err != nil:
		return err.Error()
	case r.StatusCode != 200 || r.Header.Get("Content-Type") != "image/png":
		return r.Status
	case !bytes.Equal(b, picture(size)):
		return "other bytes"
	}
	return ""
}

func TestWorkers(t *testing.T) {
	w, web := start(t)

	t.Run("pictures", func(t *testing.T) {
		for _, size := range []int{8, 60 << 10, 1 << 20, 5 << 20} {
			if said := get(web, "a.example", size); said != "" {
				t.Errorf("%d: %s", size, said)
			}
		}
	})

	t.Run("refusals", func(t *testing.T) {
		for at, want := range map[string]int{"https://a.example/page": 415, "https://a.example/5242881": 413, "https://yoka.example/9": 403, "https://127.0.0.1/9": 403, "https://a.example/moved": 200} {
			r, err := web.Get(at)
			if err != nil {
				t.Errorf("%s: %v", at, err)
				continue
			}
			r.Body.Close()
			if r.StatusCode != want {
				t.Errorf("%s: %s", at, r.Status)
			}
		}
	})

	t.Run("what the server sees", func(t *testing.T) {
		var all []seen
		if err := json.Unmarshal([]byte(w.tell(t, "seen")), &all); err != nil || len(all) == 0 {
			t.Fatalf("%v %v", all, err)
		}
		for _, s := range all {
			for _, name := range s.Headers {
				if !slices.Contains([]string{"accept", "accept-encoding", "user-agent", "host", "cf-worker", "content-length", "cache-control", "pragma", "x-real-ip"}, name) {
					t.Errorf("%s%s: %s", s.Host, s.Pathname, name)
				}
			}
		}
	})

	t.Run("slow servers stop nobody", func(t *testing.T) {
		var wait sync.WaitGroup
		for range 40 {
			wait.Go(func() {
				if said := get(web, "slow.example", 60<<10); said != "" {
					t.Error(said)
				}
			})
		}
		w.tell(t, "held 40")
		if said := get(web, "a.example", 60<<10); said != "" {
			t.Error(said)
		}
		w.tell(t, "release")
		wait.Wait()
	})
}
