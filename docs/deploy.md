# Deploying ohttp-gateway

English | [简体中文](deploy.zh-CN.md)

This guide covers key generation, deploying `ohttp-gateway` on Cloudflare Workers, on a Linux server behind a reverse proxy, and with Docker or Docker Compose, plus key/token rotation, verification, and troubleshooting.

## Prerequisites

1. **Deploy the gateway before [ohttp-relay](https://github.com/yoka-project/ohttp-relay)** — the relay needs the gateway's URL and one of its `TOKENS`.
2. **A custom domain with HTTPS** — e.g. `https://gateway.example`.
3. **A trusted, backed-up local machine for key management** — `ohttp-gateway rotate` creates an offline Ed25519 root signing key (`root`) that must stay backed up and off the gateway host.
4. **Separate operators (production privacy requirement)** — to preserve Oblivious HTTP privacy guarantees, run the relay and the gateway under separate operators and accounts. On Cloudflare, do not host both Workers under the same zone unless testing.

## Step 1: Generate Keys and Relay Token

Install `ohttp-gateway` locally (via [Releases](https://github.com/yoka-project/ohttp-gateway/releases) or `go install github.com/yoka-project/ohttp-gateway/cmd/ohttp-gateway@latest`), then run:

```sh
ohttp-gateway rotate ~/ohttp-keys
```

Sample output:

```text
key   0
until 2027-05-01
root  <base64-ed25519-public-key>
```

Files created in `~/ohttp-keys` (permissions `0700` dir, `0600` files):

| File | Sensitivity | Purpose |
|---|---|---|
| `root` | **Offline secret** | Base64-encoded Ed25519 **private signing seed**. Back it up securely (e.g. password manager / offline vault). **Never** upload it to the gateway server, Workers, or Git. |
| `keys` | Server secret | Comma-separated HPKE private key(s) (`KEYS` secret on the gateway). |
| `published` | Server secret / public list | Base64-encoded signed key list valid for 120 days (`PUBLISHED` on the gateway). |

> **Do not confuse the two `root` values:** the `root` **file** (`~/ohttp-keys/root`) is the private signing seed; the `root` line **printed to stdout** is the Ed25519 **public key** you distribute to clients (for example, Yoka Mail's *Settings → Privacy & Security → Add Relay*).

Generate a shared token for the relay:

```sh
openssl rand -base64 32
```

Share this token securely with the `ohttp-relay` operator.

## Configuration Reference

| Name | Required | Default | Description |
|---|---|---|---|
| `KEYS` | yes | — | Comma-separated OHTTP private keys from `~/ohttp-keys/keys` (1 key normally; 2 keys during rotation). |
| `PUBLISHED` | yes | — | Base64-encoded signed key list from `~/ohttp-keys/published`. Must contain the public config of at least one key in `KEYS`. |
| `TOKENS` | yes | — | Comma-separated bearer tokens accepted in `Authorization: Bearer <token>`. Unmatched requests receive `404`. |
| `REFUSED` | recommended | empty | Comma-separated domains (and all subdomains) the gateway refuses to fetch. Set at least your relay and gateway domains (e.g. `example.com` or `relay.example,gateway.example`). |
| `LISTEN` | no | `127.0.0.1:8080` (`:8080` in Docker) | TCP address for the server binary (`-listen` flag overrides `LISTEN`). |

Config file (`-env gateway.env`) uses `NAME=value` lines (blank lines and `#` comments are ignored; values are not unquoted). Environment variables override values in the file.

Runtime limits built into the gateway:

- Outer OHTTP request body limit: 16 KB
- Fetched image size limit: 5 MB (padded to 32 KB multiples in sealed responses)
- Redirect limit: 5 hops, `Referer` removed, each hop re-validated
- Rate limit: 600 requests / 60 s per destination image host
- Timeouts: 10 s headers, 10 s upstream connect, 20 s upstream response headers, 60 s total request
- SSRF protection: direct outbound connections (ignores HTTP proxy env vars); private, loopback, link-local, metadata, and reserved IPs are refused after DNS resolution

---

## Option 1: Cloudflare Workers

`cmd/worker` compiles `ohttp-gateway` to WebAssembly (`wasip1/wasm`) and runs it on Cloudflare Workers. `wrangler.jsonc` enables `global_fetch_strictly_public`, disables `workers_dev`, `preview_urls`, and `observability`, and binds a rate limiter (`LIMIT`, 600 req / 60 s per destination host).

### Requirements

- Cloudflare **Workers Paid** plan
- Your domain (`gateway.example`) managed as an active zone in Cloudflare
- Go 1.27+ and Node.js 24+

### Manual deployment

1. Authenticate `wrangler`:

   ```sh
   npx wrangler login
   ```

2. Upload secrets once (from `cmd/worker`):

   ```sh
   cd cmd/worker
   npx wrangler secret put KEYS < ~/ohttp-keys/keys
   npx wrangler secret put PUBLISHED < ~/ohttp-keys/published
   openssl rand -base64 32 | tee /dev/tty | npx wrangler secret put TOKENS
   cd ../..
   ```

   Save the printed token for `ohttp-relay` (or pipe an existing token into `wrangler secret put TOKENS`).

3. Build the Wasm bundle and deploy:

   ```sh
   make deploy DOMAIN=gateway.example REFUSED=example VERSION=v0.1.0
   ```

   Replace `REFUSED=example` with a comma-separated list covering at least your relay and gateway domains.

4. Verify unauthenticated probing returns `404`:

   ```sh
   make probe DOMAIN=gateway.example
   ```

5. After deploying `ohttp-relay`, verify client IP privacy by tailing one request through the relay:

   ```sh
   npx wrangler tail ohttp-gateway --format json | jq '.event.request.headers'
   ```

   Confirm `cf-connecting-ip` is **not** your client IP.

### Automated deployment via GitHub Actions

`.github/workflows/deploy.yml` is called automatically by `release.yml` on every `v*` tag when `DOMAIN` is configured.

1. Set **Repository Variables** (*Settings → Secrets and variables → Actions → Variables*):

   | Variable | Example |
   |---|---|
   | `DOMAIN` | `gateway.example` |
   | `REFUSED` | `relay.example,gateway.example` |

2. Create a GitHub **Environment** named `production` (*Settings → Environments*) and add its **Secrets**:

   | Secret | Value |
   |---|---|
   | `CLOUDFLARE_ACCOUNT_ID` | Your Cloudflare Account ID |
   | `CLOUDFLARE_API_TOKEN` | API token created from the **Edit Cloudflare Workers** template |

3. Set the runtime secrets (`KEYS`, `PUBLISHED`, `TOKENS`) on the Worker using `wrangler secret put` (GitHub Actions does not store or upload them).

4. Every `v*` tag now runs tests, builds binaries and Docker images, and deploys + probes the Worker.

### Rollback (Cloudflare Workers)

Run the **Deploy** workflow manually (*Actions → Deploy → Run workflow*) with an earlier release tag (e.g. `v0.1.0`).

---

## Option 2: Linux Server (Binary + systemd + Reverse Proxy)

The `ohttp-gateway` binary speaks plain HTTP. Bind it to `127.0.0.1:8080` behind a TLS-terminating reverse proxy.

### 1. Install the binary

```sh
curl -fLO https://github.com/yoka-project/ohttp-gateway/releases/latest/download/ohttp-gateway-linux-amd64
gh attestation verify ohttp-gateway-linux-amd64 --repo yoka-project/ohttp-gateway
sudo install -m 0755 ohttp-gateway-linux-amd64 /usr/local/bin/ohttp-gateway
```

(Use `linux-arm64` on ARM64 servers.)

### 2. Create service user and config file

```sh
sudo useradd --system --no-create-home --shell /usr/sbin/nologin ohttp-gateway
sudo install -d -m 0750 -o root -g ohttp-gateway /etc/ohttp-gateway
```

Create `/etc/ohttp-gateway/gateway.env` using the contents of `~/ohttp-keys/keys` and `~/ohttp-keys/published` (do **not** copy `~/ohttp-keys/root` onto the server):

```ini
KEYS=<contents-of-keys-file>
PUBLISHED=<contents-of-published-file>
TOKENS=<shared-relay-token>
REFUSED=relay.example,gateway.example
LISTEN=127.0.0.1:8080
```

Lock down permissions:

```sh
sudo chown root:ohttp-gateway /etc/ohttp-gateway/gateway.env
sudo chmod 0640 /etc/ohttp-gateway/gateway.env
```

### 3. Configure systemd

Create `/etc/systemd/system/ohttp-gateway.service`:

```ini
[Unit]
Description=ohttp-gateway
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=ohttp-gateway
Group=ohttp-gateway
ExecStart=/usr/local/bin/ohttp-gateway -env /etc/ohttp-gateway/gateway.env
Restart=on-failure
RestartSec=2s
TimeoutStopSec=65s
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ProtectHome=true
CapabilityBoundingSet=
RestrictAddressFamilies=AF_INET AF_INET6

[Install]
WantedBy=multi-user.target
```

Enable and start:

```sh
sudo systemctl daemon-reload
sudo systemctl enable --now ohttp-gateway
sudo systemctl status ohttp-gateway
```

### 4. Configure a reverse proxy

Chunked OHTTP streams images up to 5 MB incrementally, so disable proxy buffering and access logs. Make sure the `Authorization` header is forwarded unchanged.

#### Caddy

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

#### Nginx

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

Note: `ohttp-gateway` fetches pictures directly via `server.PublicWeb()`. It does not need `CLIENT_HEADER` (its rate limit is keyed by destination picture host, not client IP) and intentionally ignores `HTTP_PROXY` / `HTTPS_PROXY` environment variables.

---

## Option 3: Docker and Docker Compose

The official container image (`ghcr.io/yoka-project/ohttp-gateway`) runs on `distroless/static-debian13:nonroot`, defaults to `LISTEN=:8080`, and exposes port `8080`.

### Verify and run a single container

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

### Docker Compose (with Caddy)

```yaml
services:
  gateway:
    image: ghcr.io/yoka-project/ohttp-gateway:latest
    restart: unless-stopped
    read_only: true
    cap_drop: [ALL]
    security_opt: [no-new-privileges:true]
    env_file: ./gateway.env
    environment:
      LISTEN: ":8080"

  caddy:
    image: caddy:2
    restart: unless-stopped
    ports:
      - "80:80"
      - "443:443"
    volumes:
      - ./Caddyfile:/etc/caddy/Caddyfile:ro
      - caddy_data:/data
    depends_on:
      - gateway

volumes:
  caddy_data:
```

In `Caddyfile`, replace `127.0.0.1:8080` with `gateway:8080`.

---

## Verification

1. **Unauthenticated requests return `404`:**

   ```sh
   curl -s -o /dev/null -w '%{http_code}\n' https://gateway.example/keys
   # Expect: 404
   ```

2. **Authenticated key fetch returns `200`:**

   ```sh
   curl -i -H "Authorization: Bearer <TOKEN>" https://gateway.example/keys
   ```

   Expect `200 OK` and `Content-Type: application/vnd.yoka.signed-ohttp-keys` with a non-empty binary payload.

3. **Invalid outer request is rejected cleanly:**

   ```sh
   curl -s -o /dev/null -w '%{http_code}\n' \
     -X POST \
     -H "Authorization: Bearer <TOKEN>" \
     -H "Content-Type: text/plain" \
     https://gateway.example/
   # Expect: 415
   ```

4. **End-to-end check through the relay:**

   Once `ohttp-relay` is configured with `GATEWAY=https://gateway.example` and `TOKEN=<TOKEN>`, confirm `curl -i https://relay.example/keys` returns `200 OK` with the same signed key list.

---

## Operations

### Zero-downtime OHTTP key rotation (every 90 days)

Signed key lists are valid for **120 days**. Rotate at least every **90 days** (set a recurring reminder).

1. **Generate a new key and signed list** on your offline/backed-up machine:

   ```sh
   ohttp-gateway rotate ~/ohttp-keys
   ```

   `~/ohttp-keys/keys` now contains `newKey,oldKey`, and `~/ohttp-keys/published` advertises `newKey` signed by the same `root` key.

2. **Step A — Deploy `KEYS` first** (so every instance can decrypt both old and new keys before clients see `newKey`):
   - **Cloudflare Workers**: `cd cmd/worker && npx wrangler secret put KEYS < ~/ohttp-keys/keys`
   - **systemd / Docker**: update `KEYS` in `gateway.env` and restart/recreate the service

3. **Wait a few minutes** for all instances/isolates to pick up the new `KEYS`.

4. **Step B — Deploy `PUBLISHED`** (clients begin encrypting with `newKey`):
   - **Cloudflare Workers**: `cd cmd/worker && npx wrangler secret put PUBLISHED < ~/ohttp-keys/published`
   - **systemd / Docker**: update `PUBLISHED` in `gateway.env` and restart/recreate the service

   Verify `GET /keys` (with `Authorization: Bearer <TOKEN>`) returns `200`.

5. **Step C — Retire the old key after 7 days** (once all cached client key lists have refreshed):

   ```sh
   ohttp-gateway retire ~/ohttp-keys
   ```

   Then push the updated `~/ohttp-keys/keys` (now containing only `newKey`) to `KEYS` and restart/redeploy.

> **Important:** Always update `KEYS` **before** `PUBLISHED`. Updating `PUBLISHED` first causes startup failure (`gateway: PUBLISHED names none of KEYS`) or `ohttp-key` decryption errors on instances that do not have the new private key yet.

### Zero-downtime relay token rotation

1. Add the new token to `TOKENS` alongside the existing one: `TOKENS=old,new`.
2. Update `TOKEN=new` on `ohttp-relay` and verify `https://relay.example/keys` returns `200`.
3. Remove the old token from `TOKENS` on the gateway: `TOKENS=new`.

### Upgrading

- **Binary**: replace `/usr/local/bin/ohttp-gateway` and run `sudo systemctl restart ohttp-gateway`.
- **Docker**: pull the new image tag and run `docker compose up -d`.
- **Cloudflare Workers**: push a release tag (with CI/CD) or run `make deploy DOMAIN=... REFUSED=... VERSION=...`.

---

## Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| Startup fails: `gateway: TOKENS is empty` | `TOKENS` not configured | Set `TOKENS` in `gateway.env` or run `wrangler secret put TOKENS`. |
| Startup fails: `gateway: KEYS: number N: ...` | Corrupted key entry, extra quotes, or line breaks inside `KEYS` | Re-export directly from `~/ohttp-keys/keys` without surrounding quotes. |
| Startup fails: `gateway: PUBLISHED is not base64` | `PUBLISHED` truncated, wrapped, or quoted | Copy the exact single-line base64 string from `~/ohttp-keys/published`. |
| Startup fails: `gateway: PUBLISHED names none of KEYS` | `PUBLISHED` was updated before `KEYS`, or files are from different rotations | Update `KEYS` from `~/ohttp-keys/keys` first, then `PUBLISHED` from `~/ohttp-keys/published`. |
| All requests return `404` | Missing/wrong `Authorization: Bearer <token>`, or reverse proxy stripped `Authorization` | Verify `TOKENS` matches the relay's `TOKEN` and ensure the proxy forwards `Authorization`. |
| Clients reject `/keys` signature or report expired keys | Client has wrong `root` public key, or `published` passed its 120-day validity | Confirm client uses the `root` **public key** printed by `rotate` (not the file contents of `~/ohttp-keys/root`), and rotate keys before `until`. |
| Sealed `403` when fetching a valid image | Target host is an IP literal, non-standard port, or matches `REFUSED` / `local` / `internal` / `localhost` | Check `REFUSED` (for example, `REFUSED=com` would block every `.com` host). |
| Sealed `502` on self-hosted server | Upstream unreachable, > 5 redirects, or DNS resolved to a private/reserved IP (`server.PublicWeb`) | Check outbound connectivity and DNS resolution on the gateway host (ensure internal split-horizon DNS does not return private IPs for public hosts). |
| Sealed `415` on an image URL | Server returned an HTML error/login page with HTTP 200, an empty body, or an unrecognized image format | Verify the URL directly serves an image (`image/*`). |
