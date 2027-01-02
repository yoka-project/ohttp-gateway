# Docker 与 Docker Compose 部署指南（ohttp-gateway）

[English](docker.md) | 简体中文

官方镜像（`ghcr.io/yoka-project/ohttp-gateway`）基于 `distroless/static-debian13:nonroot`，默认监听 `:8080`。现成编排文件位于 `deploy/docker-compose/`。

## 验证并运行单容器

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

## Docker Compose（搭配 Caddy）

复制 `deploy/docker-compose/compose.yaml` 与 `deploy/docker-compose/Caddyfile`，将 `Caddyfile` 中的 `gateway.example` 改为你的域名，并创建 `gateway.env`（严禁把 `~/ohttp-keys/root` 复制到服务器）：

```ini
KEYS=<keys 文件的内容>
PUBLISHED=<published 文件的内容>
TOKENS=<中继共享令牌>
REFUSED=relay.example,gateway.example
```

启动服务：

```sh
docker compose up -d
```
