WRANGLER = npx --yes wrangler@4.177.0
BUMP     = patch

.PHONY: build vet test race worker check deploy probe release e2e rotate retire

build:
	CGO_ENABLED=0 go build ./...

vet:
	go vet ./...
	GOOS=wasip1 GOARCH=wasm go vet ./cmd/worker
	go vet -tags e2e ./e2e

test:
	go test ./...

race:
	go test -race ./...

worker:
	GOOS=wasip1 GOARCH=wasm go build -buildmode=c-shared -trimpath -ldflags='-s -w' -o cmd/worker/app.wasm ./cmd/worker
	install -m 644 "$$(go list -f '{{.Dir}}' github.com/yoka-project/ohttp)/worker/worker.mjs" cmd/worker/worker.mjs

check: build vet test worker

deploy: worker
	@test -n "$(DOMAIN)" && test -n "$(REFUSED)" && test -n "$(VERSION)" || { echo "DOMAIN, REFUSED and VERSION are needed"; exit 1; }
	cd cmd/worker && $(WRANGLER) deploy --domain "$(DOMAIN)" --var "REFUSED:$(REFUSED)" --tag "$(VERSION)" --message "$(VERSION)"

probe:
	test "$$(curl --silent --output /dev/null --write-out '%{http_code}' --retry 10 --retry-delay 3 --retry-all-errors "https://$(DOMAIN)/keys")" = 404

release:
	scripts/release.sh $(BUMP)

e2e:
	go test -count=1 -tags e2e ./e2e

rotate retire:
	@test -n "$(KEYS)" || { echo "KEYS is a folder outside the repository"; exit 1; }
	go run ./cmd/rotate $(if $(filter rotate,$@),new,retire) "$(KEYS)"
