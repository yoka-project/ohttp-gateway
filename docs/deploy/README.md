# Deploy ohttp-gateway

English | [简体中文](README.zh-CN.md)

Deploy the gateway first, then the [relay](https://github.com/yoka-project/ohttp-relay/blob/main/docs/deploy/README.md). Run the relay and the gateway in different accounts or on different providers, never on one host.

## 1. Generate keys

On your own computer:

```sh
go install github.com/yoka-project/ohttp-gateway/cmd/ohttp-gateway@latest
ohttp-gateway rotate ~/ohttp-keys
(umask 077 && openssl rand -base64 32 | tr -d '\n' > ~/ohttp-keys/token)
```

| File in `~/ohttp-keys` | Goes to |
|---|---|
| `keys` | `KEYS` of the gateway |
| `published` | `PUBLISHED` of the gateway |
| `token` | `TOKENS` of the gateway, `TOKEN` of the relay |
| `root` | Offline backup only. Never upload it. |

Keep the `root` line that `rotate` prints: Yoka Mail asks for it.

## 2. Choose a platform

| Platform | Free plan | Deploy | Guide |
|---|---|---|---|
| Cloudflare Workers | Yes | [![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/yoka-project/ohttp-gateway/tree/main/ts) | [Cloudflare](cloudflare.md) |
| Vercel | Yes | [![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fyoka-project%2Fohttp-gateway&root-directory=ts%2Fplatforms%2Fvercel&env=KEYS,PUBLISHED,TOKENS,REFUSED&project-name=ohttp-gateway) | [Vercel](vercel.md) |
| AWS Lambda | Yes | SAM (`template.yaml`) | [AWS Lambda](aws-lambda.md) |
| Koyeb | Yes, sleeps when idle | [![Deploy to Koyeb](https://www.koyeb.com/static/images/deploy/button.svg)](https://app.koyeb.com/deploy?type=docker&name=ohttp-gateway&image=ghcr.io%2Fyoka-project%2Fohttp-gateway%3Alatest&ports=8080%3Bhttp%3B%2F&env%5BLISTEN%5D=%3A8080&env%5BKEYS%5D=&env%5BPUBLISHED%5D=&env%5BTOKENS%5D=&env%5BREFUSED%5D=) | [Koyeb](koyeb.md) |
| Google Cloud Run | Yes, 1 GiB egress a month | CLI / Console | [Cloud Run](cloud-run.md) |
| Render | Yes, sleeps when idle | Blueprint (`deploy/render/render.yaml`) | [Render](render.md) |
| Docker / Compose | Self-hosted | `compose.yaml` | [Docker](docker.md) |
| Linux VPS | Self-hosted | Binary + Caddy/Nginx | [Linux](linux.md) |

## 3. Check

[Verification](operations.md#verification)

## Settings

| Name | Required | Default | Description |
|---|---|---|---|
| `KEYS` | Yes | — | Contents of `~/ohttp-keys/keys` (comma-separated). |
| `PUBLISHED` | Yes | — | Contents of `~/ohttp-keys/published` (single-line Base64). |
| `TOKENS` | Yes | — | Comma-separated bearer tokens accepted from relays; invalid requests receive `404`. |
| `REFUSED` | Recommended | empty | Comma-separated domains refused for image fetching (include relay and gateway domains, e.g. `relay.example,gateway.example`). |
| `LISTEN` | No (Go only) | `127.0.0.1:8080` (`:8080` in Docker) | Listen address (`-listen` flag overrides `LISTEN`). |
