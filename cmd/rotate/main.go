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

const valid = 120 * 24 * time.Hour

var text = base64.StdEncoding

func main() {
	log.SetFlags(0)
	if len(os.Args) != 3 {
		log.Fatal("rotate new|retire <folder>")
	}
	act := map[string]func(string, time.Time) (string, error){"new": renew, "retire": retire}[os.Args[1]]
	if act == nil {
		log.Fatal("rotate new|retire <folder>")
	}
	said, err := act(os.Args[2], time.Now())
	if err != nil {
		log.Fatal(err)
	}
	fmt.Println(said)
}

func renew(folder string, now time.Time) (string, error) {
	if err := os.MkdirAll(folder, 0o700); err != nil {
		return "", err
	}
	root, err := signer(filepath.Join(folder, "root"))
	if err != nil {
		return "", err
	}
	old, err := keys(folder)
	if err != nil {
		return "", err
	}
	var id byte
	if len(old) > 0 {
		id = old[0].Config().ID + 1
		old = old[:1]
	}
	k, err := ohttp.NewKey(id, hpke.DHKEM(ecdh.X25519()))
	if err != nil {
		return "", err
	}
	if err := save(folder, append([]ohttp.Key{k}, old...)); err != nil {
		return "", err
	}
	until := now.Add(valid)
	published := signed.Sign(root, until, k.Config())
	if err := write(filepath.Join(folder, "published"), text.EncodeToString(published)); err != nil {
		return "", err
	}
	return fmt.Sprintf("key %d, valid until %s\nroot %s", id, until.UTC().Format(time.DateOnly), text.EncodeToString(root.Public().(ed25519.PublicKey))), nil
}

func retire(folder string, _ time.Time) (string, error) {
	all, err := keys(folder)
	if err != nil {
		return "", err
	}
	if len(all) < 2 {
		return "", errors.New("rotate: there is no old key")
	}
	return fmt.Sprintf("key %d only", all[0].Config().ID), save(folder, all[:1])
}

func signer(path string) (ed25519.PrivateKey, error) {
	b, err := os.ReadFile(path)
	if errors.Is(err, fs.ErrNotExist) {
		_, k, err := ed25519.GenerateKey(nil)
		if err != nil {
			return nil, err
		}
		return k, write(path, text.EncodeToString(k.Seed()))
	}
	if err != nil {
		return nil, err
	}
	seed, err := text.DecodeString(strings.TrimSpace(string(b)))
	if err != nil || len(seed) != ed25519.SeedSize {
		return nil, fmt.Errorf("rotate: %s is not a signing key", path)
	}
	return ed25519.NewKeyFromSeed(seed), nil
}

func keys(folder string) ([]ohttp.Key, error) {
	b, err := os.ReadFile(filepath.Join(folder, "keys"))
	if errors.Is(err, fs.ErrNotExist) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	var all []ohttp.Key
	for one := range strings.SplitSeq(strings.TrimSpace(string(b)), ",") {
		b, err := text.DecodeString(one)
		if err != nil {
			return nil, errors.New("rotate: keys is damaged")
		}
		k, err := ohttp.ParseKey(b)
		if err != nil {
			return nil, err
		}
		all = append(all, k)
	}
	return all, nil
}

func save(folder string, all []ohttp.Key) error {
	var list []string
	for _, k := range all {
		b, err := k.Bytes()
		if err != nil {
			return err
		}
		list = append(list, text.EncodeToString(b))
	}
	return write(filepath.Join(folder, "keys"), strings.Join(list, ","))
}

func write(path, content string) error {
	next := path + ".next"
	if err := os.WriteFile(next, []byte(content), 0o600); err != nil {
		return err
	}
	return os.Rename(next, path)
}
