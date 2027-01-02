# Docker & Docker Compose Deployment (ohttp-gateway)

English | [简体中文](docker.zh-CN.md)

The official image (`ghcr.io/yoka-project/ohttp-gateway`) is built on `distroless/static-debian13:nonroot`, listens on `:8080`, and exposes port `8080`. Ready-to-use manifests live in `deploy/docker-compose/`.

## Verify & Run Single Container

```sh
gh attestation verify oci://ghcr.io/yoka-project/ohttp-gateway:latest --repo yoka-project/ohttp-gateway

docker run -d \
  --name ohttp-gateway \
  --restart unless-stopped \
  --read-only \
  --cap-drop ALL \
  --security-opt no-new-privileges \
  --env-file /etc/ohttp-gateway/gateway.env \
  -e LISTEN=:8080 \
  -p 127.0.0.1:8080:8080 \
  ghcr.io/yoka-project/ohttp-gateway:latest
```

## Docker Compose with Caddy

Copy `deploy/docker-compose/compose.yaml` and `deploy/docker-compose/Caddyfile`, replace `gateway.example` in `Caddyfile`, and create `gateway.env` (never copy `~/ohttp-keys/root` onto the server):

```ini
KEYS=<contents of ~/ohttp-keys/keys>
PUBLISHED=<contents of ~/ohttp-keys/published>
TOKENS=<shared-relay-token>
REFUSED=relay.example,gateway.example
```

Then run:

```sh
docker compose up -d
```
