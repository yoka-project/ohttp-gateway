# Linux Server Deployment (ohttp-gateway)

English | [简体中文](linux.zh-CN.md)

The Go binary listens on `127.0.0.1:8080` and runs behind Caddy or Nginx for TLS termination. Suitable for any Linux VPS including Oracle Cloud Always Free ARM instances.

## 1. Install Binary

```sh
curl -fLO https://github.com/yoka-project/ohttp-gateway/releases/latest/download/ohttp-gateway-linux-amd64
gh attestation verify ohttp-gateway-linux-amd64 --repo yoka-project/ohttp-gateway
sudo install -m 0755 ohttp-gateway-linux-amd64 /usr/local/bin/ohttp-gateway
```

(Use `linux-arm64` on ARM64 servers such as Oracle Cloud Ampere A1.)

## 2. Create Service User & Config

```sh
sudo useradd --system --no-create-home --shell /usr/sbin/nologin ohttp-gateway
sudo install -d -m 0750 -o root -g ohttp-gateway /etc/ohttp-gateway
```

Create `/etc/ohttp-gateway/gateway.env` (never copy `~/ohttp-keys/root` to the server):

```ini
KEYS=<contents of ~/ohttp-keys/keys>
PUBLISHED=<contents of ~/ohttp-keys/published>
TOKENS=<shared-relay-token>
REFUSED=relay.example,gateway.example
LISTEN=127.0.0.1:8080
```

```sh
sudo chown root:ohttp-gateway /etc/ohttp-gateway/gateway.env
sudo chmod 0640 /etc/ohttp-gateway/gateway.env
```

## 3. Install systemd Unit

Copy `deploy/systemd/ohttp-gateway.service` to `/etc/systemd/system/ohttp-gateway.service`, then:

```sh
sudo systemctl daemon-reload
sudo systemctl enable --now ohttp-gateway
sudo systemctl status ohttp-gateway
```

## 4. Configure Reverse Proxy

Disable response buffering for chunked OHTTP streaming (up to 5 MB images), disable access logs, and preserve the `Authorization` header.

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
