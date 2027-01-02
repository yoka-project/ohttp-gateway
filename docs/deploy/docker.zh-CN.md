# 部署 ohttp-gateway 到 Docker

[English](docker.md) | 简体中文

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

## Docker Compose（搭配 Caddy）

1. 将 `deploy/docker-compose/` 中的 `compose.yaml` 和 `Caddyfile` 复制到服务器。
2. 在 `Caddyfile` 中填写你的域名。
3. 创建 `gateway.env`：

```ini
KEYS=<keys 文件的内容>
PUBLISHED=<published 文件的内容>
TOKENS=<中继共享令牌>
REFUSED=relay.example,gateway.example
```

4. 启动：

```sh
docker compose up -d
```
