# 部署 ohttp-gateway 到 Linux

[English](linux.md) | 简体中文

## 1. 安装

```sh
curl -fLO https://github.com/yoka-project/ohttp-gateway/releases/latest/download/ohttp-gateway-linux-amd64
gh attestation verify ohttp-gateway-linux-amd64 --repo yoka-project/ohttp-gateway
sudo install -m 0755 ohttp-gateway-linux-amd64 /usr/local/bin/ohttp-gateway
```

ARM64 服务器使用 `linux-arm64`。

## 2. 配置

```sh
sudo useradd --system --no-create-home --shell /usr/sbin/nologin ohttp-gateway
sudo install -d -m 0750 -o root -g ohttp-gateway /etc/ohttp-gateway
```

创建 `/etc/ohttp-gateway/gateway.env`：

```ini
KEYS=<keys 文件的内容>
PUBLISHED=<published 文件的内容>
TOKENS=<中继共享令牌>
REFUSED=relay.example,gateway.example
LISTEN=127.0.0.1:8080
```

```sh
sudo chown root:ohttp-gateway /etc/ohttp-gateway/gateway.env
sudo chmod 0640 /etc/ohttp-gateway/gateway.env
```

## 3. 启动

将 `deploy/systemd/ohttp-gateway.service` 复制到 `/etc/systemd/system/ohttp-gateway.service`，然后启动：

```sh
sudo systemctl daemon-reload
sudo systemctl enable --now ohttp-gateway
sudo systemctl status ohttp-gateway
```

## 4. 添加 HTTPS

使用 Caddy 或 Nginx。

### Caddy

```caddyfile
gateway.example {
	log {
		output discard
	}
	reverse_proxy 127.0.0.1:8080 {
		flush_interval -1
	}
}
```

### Nginx

```nginx
server {
    listen 443 ssl;
    listen [::]:443 ssl;
    http2 on;
    server_name gateway.example;

    ssl_certificate     /etc/letsencrypt/live/gateway.example/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/gateway.example/privkey.pem;

    access_log off;
    client_max_body_size 16k;

    location / {
        proxy_pass http://127.0.0.1:8080;
        proxy_http_version 1.1;
        proxy_set_header Connection "";

        proxy_request_buffering off;
        proxy_buffering off;
        proxy_read_timeout 65s;
        proxy_send_timeout 65s;
    }
}
```
