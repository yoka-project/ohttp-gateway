.PHONY: build vet test race worker deploy check e2e rotate retire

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

deploy: check worker
	cd cmd/worker && npx wrangler deploy

e2e:
	go test -count=1 -tags e2e ./e2e

rotate retire:
	@test -n "$(KEYS)" || { echo "KEYS=<folder outside the repository>"; exit 1; }
	go run ./cmd/rotate $(if $(filter rotate,$@),new,retire) "$(KEYS)"

check: build vet test worker
