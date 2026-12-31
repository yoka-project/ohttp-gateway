package gateway

import (
	"errors"
	"go/build"
	"io/fs"
	"path/filepath"
	"slices"
	"strings"
	"testing"
)

const project = "github.com/yoka-project/"

var layers = map[string][]string{
	".":          {"ohttp", "ohttp/signed"},
	"cmd/worker": {"ohttp-gateway", "ohttp/worker"},
	"cmd/rotate": {"ohttp", "ohttp/signed"},
}

func TestImports(t *testing.T) {
	wasm := build.Default
	wasm.GOOS, wasm.GOARCH = "wasip1", "wasm"
	seen := map[string]bool{}
	err := filepath.WalkDir(".", func(path string, d fs.DirEntry, err error) error {
		if err != nil || !d.IsDir() {
			return err
		}
		if d.Name() == ".git" || d.Name() == "node_modules" {
			return fs.SkipDir
		}
		pkg, err := wasm.ImportDir(path, 0)
		if _, ok := errors.AsType[*build.NoGoError](err); ok {
			return nil
		}
		if err != nil {
			return err
		}
		dir := filepath.ToSlash(path)
		allowed, ok := layers[dir]
		if !ok {
			t.Errorf("%s is not in layers", dir)
		}
		seen[dir] = true
		for _, p := range pkg.Imports {
			if first, _, _ := strings.Cut(p, "/"); strings.Contains(first, ".") && !slices.Contains(allowed, strings.TrimPrefix(p, project)) {
				t.Errorf("%s imports %s", dir, p)
			}
		}
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
	for dir := range layers {
		if !seen[dir] {
			t.Errorf("layers lists %s, which is no package", dir)
		}
	}
}
