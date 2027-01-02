# Deploy ohttp-gateway to Docker

English | [简体中文](docker.zh-CN.md)

## Docker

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

1. Copy `compose.yaml` and `Caddyfile` from `deploy/docker-compose/` to the server.
2. Put your domain in `Caddyfile`.
3. Create `gateway.env`:

```ini
KEYS=<contents of ~/ohttp-keys/keys>
PUBLISHED=<contents of ~/ohttp-keys/published>
TOKENS=<shared-relay-token>
REFUSED=relay.example,gateway.example
```

4. Start:

```sh
docker compose up -d
```
