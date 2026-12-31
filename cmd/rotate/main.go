package main

import (
	"crypto/ecdh"
	"crypto/ed25519"
	"crypto/hpke"
	"encoding/base64"
	"errors"
	"fmt"
	"io/fs"
	"log"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/yoka-project/ohttp"
	"github.com/yoka-project/ohttp/signed"
)

const (
	days  = 120
	usage = "rotate new|retire <folder>"
)

type folder string

func main() {
	log.SetFlags(0)
	if len(os.Args) != 3 {
		log.Fatal(usage)
	}
	f := folder(os.Args[2])
	var err error
	switch os.Args[1] {
	case "new":
		err = f.renew()
	case "retire":
		err = f.retire()
	default:
		log.Fatal(usage)
	}
	if err != nil {
		log.Fatal(err)
	}
}

func (f folder) renew() error {
	if err := os.MkdirAll(string(f), 0o700); err != nil {
		return err
	}
	root, err := f.root()
	if err != nil {
		return err
	}
	keys, err := f.read("keys")
	if err != nil {
		return err
	}
	current, _, _ := strings.Cut(keys, ",")
	var id byte
	if current != "" {
		var k ohttp.Key
		if err := k.UnmarshalText([]byte(current)); err != nil {
			return err
		}
		id = k.Config().ID + 1
	}
	k, err := ohttp.NewKey(id, hpke.DHKEM(ecdh.X25519()))
	if err != nil {
		return err
	}
	text, err := k.MarshalText()
	if err != nil {
		return err
	}
	if err := f.write("keys", strings.TrimSuffix(string(text)+","+current, ",")); err != nil {
		return err
	}
	until := time.Now().AddDate(0, 0, days)
	if err := f.write("published", base64.StdEncoding.EncodeToString(signed.Sign(root, until, k.Config()))); err != nil {
		return err
	}
	fmt.Printf("key   %d\nuntil %s\nroot  %s\n", id, until.Format(time.DateOnly), base64.StdEncoding.EncodeToString(root.Public().(ed25519.PublicKey)))
	return nil
}

func (f folder) retire() error {
	keys, err := f.read("keys")
	if err != nil {
		return err
	}
	current, _, two := strings.Cut(keys, ",")
	if !two {
		return errors.New("rotate: there is no old key")
	}
	return f.write("keys", current)
}

func (f folder) root() (ed25519.PrivateKey, error) {
	text, err := f.read("root")
	if err != nil {
		return nil, err
	}
	if text == "" {
		_, root, err := ed25519.GenerateKey(nil)
		if err != nil {
			return nil, err
		}
		return root, f.write("root", base64.StdEncoding.EncodeToString(root.Seed()))
	}
	seed, err := base64.StdEncoding.DecodeString(text)
	if err != nil || len(seed) != ed25519.SeedSize {
		return nil, errors.New("rotate: root is damaged")
	}
	return ed25519.NewKeyFromSeed(seed), nil
}

func (f folder) read(name string) (string, error) {
	b, err := os.ReadFile(filepath.Join(string(f), name))
	if errors.Is(err, fs.ErrNotExist) {
		return "", nil
	}
	return strings.TrimSpace(string(b)), err
}

func (f folder) write(name, text string) error {
	path := filepath.Join(string(f), name)
	if err := os.WriteFile(path+".next", []byte(text), 0o600); err != nil {
		return err
	}
	return os.Rename(path+".next", path)
}
