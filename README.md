# ohttp-gateway

[![CI](https://github.com/yoka-project/ohttp-gateway/actions/workflows/ci.yml/badge.svg)](https://github.com/yoka-project/ohttp-gateway/actions/workflows/ci.yml)

Oblivious HTTP gateway in Go and TypeScript that opens sealed requests from [ohttp-relay](https://github.com/yoka-project/ohttp-relay) and fetches remote images without learning who asked.

English | [简体中文](README.zh-CN.md)

## How It Works

```text
client ──sealed──▶ relay ──sealed──▶ gateway ──▶ picture server
```

| | Relay | Gateway | Picture server |
|---|---|---|---|
| Client address | yes | no | no |
| Picture and URL | no | yes | yes |

This separation holds only when different operators run the relay and the gateway.

The gateway fetches images only, forwards no client headers, and keeps no logs, cache, or storage.

## HTTP Interface

Every request requires `Authorization: Bearer <token>` matching an entry in `TOKENS`; unauthenticated requests receive `404`.

| Endpoint | Behavior |
|---|---|
| `POST /` | Accepts `message/ohttp-chunked-req` up to 16 KB containing an inner `GET` request with no body |
| `GET /keys` | Returns the signed key list (`application/vnd.yoka.signed-ohttp-keys`, see [ohttp/signed](https://github.com/yoka-project/ohttp/blob/main/docs/protocol.md#signed-keys)) |

Sealed responses (returned inside the OHTTP stream):

| Status | Meaning |
|---|---|
| `200` | Image body, padded to a multiple of 32 KB |
| `403` | Inner request is not `GET`, has a body, or targets a disallowed URL |
| `404` | Picture server returned `404` or `410` |
| `413` | Image exceeds 5 MB |
| `415` | Response is empty or not an image |
| `429` | More than 600 requests in 60 s to one picture host |
| `502` | Any other upstream failure or redirect error |

If an image stream breaks mid-transfer or grows past 5 MB, the gateway terminates the response without its final chunk.

Unsealed responses: `400` for malformed OHTTP messages, `400` with `ohttp-key` (`application/problem+json`) for unknown keys, `415` for other outer content types, and `404` for missing or invalid relay tokens.

## Fetch Rules & Safety

| Policy | Rule |
|---|---|
| Allowed URLs | `http` on port 80, `https` on port 443, public dotted host names |
| Refused targets | IP literals, userinfo, `internal`, `local`, `localhost`, `REFUSED`, and any subdomain of them |
| Network isolation | Direct fetch (no proxy); private, loopback, link-local, metadata, and reserved IPs are refused after DNS resolution (`server.PublicWeb` on Go servers, `global_fetch_strictly_public` on Cloudflare Workers, custom DNS validation on Vercel/AWS Lambda) |
| Redirects | At most 5 hops; `Referer` stripped and host/rate limits re-checked on every hop |
| Outbound headers | `User-Agent: Mozilla/5.0`, `Accept: image/*` only; on Cloudflare Workers also `X-Real-IP: 192.0.2.1`, which Cloudflare copies into `CF-Connecting-IP` for Workers of the same zone |
| Time limits | 20 s for a server to start answering, 60 s for the whole request |
| Retention | No logs, no cache, no storage |

## Configuration

| Name | Kind | Description |
|---|---|---|
| `KEYS` | secret | Private OHTTP keys, comma-separated (at most two during rotation) |
| `PUBLISHED` | secret | Base64-encoded signed key list |
| `TOKENS` | secret | Shared relay bearer tokens, comma-separated |
| `REFUSED` | variable | Domains never fetched, comma-separated (at least your relay and gateway domains) |

Server binary and Docker only:

| Flag | Env | Description |
|---|---|---|
| `-listen` | `LISTEN` | Listen address (default `127.0.0.1:8080`; `:8080` in Docker) |
| `-env` | | Config file with `NAME=value` lines (environment variables override file values) |
| `-version` | | Print version and exit |

The gateway refuses to start if `TOKENS` is empty, any key or `PUBLISHED` is malformed, or `PUBLISHED` does not match any key in `KEYS`.

## Quick Start

### 1. Generate keys

Run on a trusted, backed-up machine (keep the `root` signing key off the gateway server and out of version control):

```sh
ohttp-gateway rotate ~/ohttp-keys
```

This creates `root` (private signing seed), `keys`, and `published`, and prints the public `root` key that clients trust.

### 2. Run the gateway

#### Binary

Prebuilt standalone binaries and archives for Linux, macOS, and Windows (`amd64`, `arm64`) are published on [Releases](https://github.com/yoka-project/ohttp-gateway/releases):

```sh
curl -fL https://github.com/yoka-project/ohttp-gateway/releases/latest/download/ohttp-gateway-linux-amd64 -o ohttp-gateway
chmod +x ohttp-gateway
./ohttp-gateway -env gateway.env -listen 127.0.0.1:8080
```

Or install with Go (1.27+):

```sh
go install github.com/yoka-project/ohttp-gateway/cmd/ohttp-gateway@latest
```

#### Docker

```sh
docker run --env-file gateway.env -p 127.0.0.1:8080:8080 ghcr.io/yoka-project/ohttp-gateway
```

| Image tag | Source |
|---|---|
| `latest`, `0.1`, `0.1.0` | Releases |
| `edge` | `main` branch |

#### Verify provenance

```sh
gh attestation verify ohttp-gateway --repo yoka-project/ohttp-gateway
gh attestation verify oci://ghcr.io/yoka-project/ohttp-gateway:latest --repo yoka-project/ohttp-gateway
```

#### Serverless (Cloudflare Workers, Vercel, AWS Lambda)

The zero-dependency TypeScript + Web Crypto implementation in `ts/` runs on **Cloudflare Workers Free & Paid** (~9 KB gzipped), **Vercel**, and **AWS Lambda (Function URL streaming)**:

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/yoka-project/ohttp-gateway/tree/main/ts)
[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fyoka-project%2Fohttp-gateway&root-directory=ts%2Fplatforms%2Fvercel&env=KEYS,PUBLISHED,TOKENS,REFUSED&project-name=ohttp-gateway)
[![Deploy to Koyeb](https://www.koyeb.com/static/images/deploy/button.svg)](https://app.koyeb.com/deploy?type=docker&name=ohttp-gateway&image=ghcr.io%2Fyoka-project%2Fohttp-gateway%3Alatest&ports=8080%3Bhttp%3B%2F&env%5BLISTEN%5D=%3A8080&env%5BKEYS%5D=&env%5BPUBLISHED%5D=&env%5BTOKENS%5D=&env%5BREFUSED%5D=)

Manual Cloudflare Workers CLI deployment:

```sh
npm ci --prefix ts
(cd ts && npx cf auth login)
make deploy DOMAIN=gateway.example REFUSED=relay.example,gateway.example VERSION=v0.1.0
cd ts
npx cf workers secrets update KEYS --worker ohttp-gateway --type secret_text < ~/ohttp-keys/keys
npx cf workers secrets update PUBLISHED --worker ohttp-gateway --type secret_text < ~/ohttp-keys/published
openssl rand -base64 32 | tee /dev/tty | npx cf workers secrets update TOKENS --worker ohttp-gateway --type secret_text
cd ..
make probe DOMAIN=gateway.example
```

## Key Lifecycle

Algorithm suite: `DHKEM(X25519, HKDF-SHA256)`, `HKDF-SHA256`, `AES-128-GCM`. Signed key lists expire after 120 days; rotate every 90 days:

1. `ohttp-gateway rotate ~/ohttp-keys`
2. Update `KEYS` from `~/ohttp-keys/keys`, wait a few minutes for rollout, then update `PUBLISHED` from `~/ohttp-keys/published`.
3. After 7 days, run `ohttp-gateway retire ~/ohttp-keys` and update `KEYS` again.

## Deployment

See the full [Deployment Guides](docs/deploy/README.md) ([简体中文](docs/deploy/README.zh-CN.md)) for every platform:

- Serverless (TypeScript): [Cloudflare Workers](docs/deploy/cloudflare.md), [Vercel](docs/deploy/vercel.md), [AWS Lambda](docs/deploy/aws-lambda.md)
- Containers & Servers (Go): [Koyeb](docs/deploy/koyeb.md), [Google Cloud Run](docs/deploy/cloud-run.md), [Render](docs/deploy/render.md), [Docker](docs/deploy/docker.md), [Linux VPS](docs/deploy/linux.md)
- [Verification, Key Rotation, Token Rotation & Troubleshooting](docs/deploy/operations.md)

## Implementations & Layout

```text
.                   Go implementation (library, CLI binary, key tools, Docker image)
ts/src              TypeScript Web Crypto OHTTP/HPKE/BHTTP core (zero runtime dependencies)
ts/platforms        Cloudflare Workers, Vercel, AWS Lambda adapters
deploy/             Container & systemd manifests (Render, Docker Compose, systemd)
e2e/                Cross-implementation end-to-end tests in the Workers runtime (miniflare)
docs/deploy/        Bilingual deployment guides (English & Simplified Chinese)
```

`gateway.New` returns an `http.Handler`, hosted on servers and containers by [ohttp/server](https://github.com/yoka-project/ohttp/blob/main/docs/server.md) with `server.PublicWeb()`.

## Development

```sh
npm ci --prefix ts
make check
make race
npm ci --prefix ../ohttp-relay/ts && npm ci --prefix e2e && make e2e
make dist
make image
```

`make e2e` needs [ohttp-relay](https://github.com/yoka-project/ohttp-relay) checked out beside this repository. It runs client, relay, gateway, and a test picture server inside the Workers runtime (`miniflare`).

## Release

1. Add release notes under `## Unreleased` in [CHANGELOG.md](CHANGELOG.md).
2. Run `make release` (or `make release BUMP=minor` for new features or breaking changes).

Pushing the tag triggers CI tests, e2e tests, the container image, the GitHub Release with attested binaries, and Workers deployment (when `DOMAIN` is configured).

After the first image push, set the [container package](https://github.com/orgs/yoka-project/packages/container/ohttp-gateway/settings) visibility to public once.

## License

[Apache-2.0](LICENSE)
