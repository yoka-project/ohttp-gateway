# Linux 服务器部署指南（ohttp-gateway）

[English](linux.md) | 简体中文

`ohttp-gateway` 二进制监听 `127.0.0.1:8080`，前端搭配 Caddy 或 Nginx 终结 TLS。适用于任意 Linux VPS 及 Oracle Cloud 永久免费 ARM 主机。

## 1. 安装二进制程序

```sh
curl -fLO https://github.com/yoka-project/ohttp-gateway/releases/latest/download/ohttp-gateway-linux-amd64
gh attestation verify ohttp-gateway-linux-amd64 --repo yoka-project/ohttp-gateway
sudo install -m 0755 ohttp-gateway-linux-amd64 /usr/local/bin/ohttp-gateway
```

（ARM64 服务器如 Oracle Cloud Ampere A1 请替换为 `linux-arm64`。）

## 2. 创建系统用户与配置文件

```sh
sudo useradd --system --no-create-home --shell /usr/sbin/nologin ohttp-gateway
sudo install -d -m 0750 -o root -g ohttp-gateway /etc/ohttp-gateway
```

创建 `/etc/ohttp-gateway/gateway.env`（严禁将 `~/ohttp-keys/root` 复制到服务器）：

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

## 3. 配置 systemd

将 `deploy/systemd/ohttp-gateway.service` 复制到 `/etc/systemd/system/ohttp-gateway.service`，然后启动：

```sh
sudo systemctl daemon-reload
sudo systemctl enable --now ohttp-gateway
sudo systemctl status ohttp-gateway
```

## 4. 配置反向代理

分块 OHTTP 会流式返回最大 5 MB 的图片，反向代理需关闭缓冲与访问日志，并确保透传 `Authorization` 请求头。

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
