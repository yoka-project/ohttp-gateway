package main

import (
	"crypto/ed25519"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/yoka-project/ohttp/signed"

	gateway "github.com/yoka-project/ohttp-gateway"
)

func TestRotate(t *testing.T) {
	folder, now := filepath.Join(t.TempDir(), "keys"), time.Unix(1_800_000_000, 0)
	read := func(name string) string {
		b, err := os.ReadFile(filepath.Join(folder, name))
		if err != nil {
			t.Fatal(err)
		}
		return string(b)
	}
	check := func(step string, id byte, count int) {
		t.Helper()
		g, err := gateway.Load(func(name string) string {
			return map[string]string{"KEYS": read("keys"), "PUBLISHED": read("published"), "TOKENS": "a"}[name]
		})
		if err != nil {
			t.Fatalf("%s: %v", step, err)
		}
		root, err := signer(filepath.Join(folder, "root"))
		if err != nil {
			t.Fatal(err)
		}
		configs, until, err := signed.Open(g.Published, now, root.Public().(ed25519.PublicKey))
		if err != nil || len(configs) != 1 || configs[0].ID != id || !until.Equal(now.Add(valid)) || len(g.Keys) != count {
			t.Errorf("%s: %v, %d keys, until %v, %v", step, configs, len(g.Keys), until, err)
		}
	}
	for i, step := range []struct {
		act   func(string, time.Time) (string, error)
		id    byte
		count int
	}{{renew, 0, 1}, {renew, 1, 2}, {retire, 1, 1}, {renew, 2, 2}, {renew, 3, 2}} {
		said, err := step.act(folder, now)
		if err != nil || strings.Contains(said, read("root")) || strings.Contains(said, read("keys")) {
			t.Fatalf("%d: %q %v", i, said, err)
		}
		check(said, step.id, step.count)
	}
	for _, name := range []string{"root", "keys", "published"} {
		if s, err := os.Stat(filepath.Join(folder, name)); err != nil || s.Mode().Perm() != 0o600 {
			t.Errorf("%s: %v %v", name, s, err)
		}
	}
	if _, err := retire(filepath.Join(t.TempDir(), "none"), now); err == nil {
		t.Error("retired nothing")
	}
}
