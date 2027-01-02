# Deploying ohttp-gateway

English | [简体中文](README.zh-CN.md)

`ohttp-gateway` ships two equivalent implementations so you can deploy it on any serverless edge platform or container/VM host:

- **TypeScript (`ts/`)** — Zero-dependency Web Crypto implementation of RFC 9180 HPKE (`DHKEM(X25519, HKDF-SHA256)` + `AES-128-GCM`), RFC 9292 BHTTP, and `draft-ietf-ohai-chunked-ohttp-08` (~9 KB gzipped) for **Cloudflare Workers (Free & Paid)**, **Vercel**, **AWS Lambda**, and **Netlify Edge Functions**.
- **Go (repository root)** — Static binary and `distroless` Docker image (`ghcr.io/yoka-project/ohttp-gateway`) for **Koyeb**, **Google Cloud Run**, **Render**, **Docker / Docker Compose**, and **Linux VPS**.

> **Privacy boundary:** Deploy `ohttp-gateway` before [ohttp-relay](https://github.com/yoka-project/ohttp-relay), and run them on **different providers or independent accounts**. Never place both on the same Cloudflare zone or host in production.

## Step 1: Generate Keys Locally

Run on a trusted local machine with offline backup (never upload `~/ohttp-keys/root` to any cloud platform or Git repository):

```sh
go install github.com/yoka-project/ohttp-gateway/cmd/ohttp-gateway@latest
ohttp-gateway rotate ~/ohttp-keys
```

Output example:

```text
key   0
until 2027-05-02
root  <base64-ed25519-public-key>
```

| Artifact | Sensitivity | Purpose |
|---|---|---|
| `~/ohttp-keys/root` | **Offline secret** | Ed25519 signing seed. Back up offline; never upload. |
| Terminal `root` output | Public | Ed25519 public key configured in Yoka Mail clients. |
| `~/ohttp-keys/keys` | Server secret | Comma-separated OHTTP private keys (`KEYS`). |
| `~/ohttp-keys/published` | Server secret | Base64 signed key configuration list (`PUBLISHED`, valid 120 days). |

Generate a shared relay token:

```sh
openssl rand -base64 32
```

## Configuration

| Name | Required | Default | Description |
|---|---|---|---|
| `KEYS` | Yes | — | Contents of `~/ohttp-keys/keys` (comma-separated). |
| `PUBLISHED` | Yes | — | Contents of `~/ohttp-keys/published` (single-line Base64). |
| `TOKENS` | Yes | — | Comma-separated bearer tokens accepted from relays; invalid requests receive `404`. |
| `REFUSED` | Recommended | empty | Comma-separated domains refused for image fetching (include relay and gateway domains, e.g. `relay.example,gateway.example`). |
| `LISTEN` | No (Go only) | `127.0.0.1:8080` (`:8080` in Docker) | Listen address (`-listen` flag overrides `LISTEN`). |

## Platform Matrix & One-Click Deploy

| Platform | Runtime | Free Tier Friendly | SSRF Protection | One-Click Deploy | Guide |
|---|---|---|---|---|---|
| **Cloudflare Workers** | TypeScript (`ts/platforms/cloudflare`) | Yes (Free & Paid, ~9 KB) | `global_fetch_strictly_public` (runtime-enforced) | [![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/yoka-project/ohttp-gateway/tree/main/ts/platforms/cloudflare) | [Cloudflare](cloudflare.md) |
| **Vercel** | TypeScript (`ts/platforms/vercel`) | Yes (Hobby Fluid Compute, 20 MB stream) | Custom `undici` DNS lookup blocking private IPs | [![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fyoka-project%2Fohttp-gateway&root-directory=ts%2Fplatforms%2Fvercel&env=KEYS,PUBLISHED,TOKENS,REFUSED&project-name=ohttp-gateway) | [Vercel](vercel.md) |
| **AWS Lambda** | TypeScript (`ts/platforms/aws-lambda`) | Yes (1M req/mo, streaming URL) | Custom `undici` DNS lookup blocking private IPs | SAM (`template.yaml`) | [AWS Lambda](aws-lambda.md) |
| **Koyeb** | Go Docker (`ghcr.io`) | Yes (1 free web service) | `server.PublicWeb()` dial control | [![Deploy to Koyeb](https://www.koyeb.com/static/images/deploy/button.svg)](https://app.koyeb.com/deploy?type=docker&name=ohttp-gateway&image=ghcr.io%2Fyoka-project%2Fohttp-gateway%3Alatest&ports=8080%3Bhttp%3B%2F&env%5BLISTEN%5D=%3A8080&env%5BKEYS%5D=&env%5BPUBLISHED%5D=&env%5BTOKENS%5D=&env%5BREFUSED%5D=) | [Koyeb](koyeb.md) |
| **Netlify Edge** | TypeScript (`ts/platforms/netlify`) | Yes (Free Edge Functions, 50 ms CPU) | Sandbox + `Deno.resolveDns` public IP check | Manual / Git import | [Netlify](netlify.md) |
| **Google Cloud Run** | Go Docker (`ghcr.io`) | Yes (Always Free, 1 GiB egress) | `server.PublicWeb()` dial control | CLI / Console | [Cloud Run](cloud-run.md) |
| **Render** | Go Docker (`ghcr.io`) | Yes (spins down on idle) | `server.PublicWeb()` dial control | Blueprint (`deploy/render/render.yaml`) | [Render](render.md) |
| **Docker / Compose** | Go Docker (`ghcr.io`) | Self-hosted | `server.PublicWeb()` dial control | `compose.yaml` | [Docker](docker.md) |
| **Linux VPS** | Go Binary + systemd | Self-hosted / Oracle Free | `server.PublicWeb()` dial control | Binary + Caddy/Nginx | [Linux](linux.md) |

## Operations

- [Verification, Key Rotation (Every 90 Days), Token Rotation & Troubleshooting](operations.md)
