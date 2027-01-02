WRANGLER = npx --yes wrangler@4.177.0
BUMP     = patch
NAME     = ohttp-gateway

.PHONY: build vet test race ts check dist image deploy probe release e2e

build:
	CGO_ENABLED=0 go build ./...

vet:
	go vet ./...
	go vet -tags e2e ./e2e

test:
	go test ./...

race:
	go test -race ./...

ts:
	npm --prefix ts run check

check: build vet test ts

dist:
	scripts/dist.sh $(NAME)

image:
	docker build --tag $(NAME) .

deploy: ts
	@test -n "$(DOMAIN)" && test -n "$(REFUSED)" && test -n "$(VERSION)" || { echo "DOMAIN, REFUSED and VERSION are needed"; exit 1; }
	cd ts/platforms/cloudflare && $(WRANGLER) deploy --domain "$(DOMAIN)" --var "REFUSED:$(REFUSED)" --tag "$(VERSION)" --message "$(VERSION)"

probe:
	test "$$(curl --silent --output /dev/null --write-out '%{http_code}' --retry 10 --retry-delay 3 --retry-all-errors "https://$(DOMAIN)/keys")" = 404

release:
	scripts/release.sh $(BUMP)

e2e:
	go test -count=1 -tags e2e ./e2e
