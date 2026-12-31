# ohttp-gateway

[![CI](https://github.com/yoka-project/ohttp-gateway/actions/workflows/ci.yml/badge.svg)](https://github.com/yoka-project/ohttp-gateway/actions/workflows/ci.yml)

Oblivious HTTP gateway in Go that fetches pictures. Receives sealed requests from [ohttp-relay](https://github.com/yoka-project/ohttp-relay).

English | [简体中文](README.zh-CN.md)

```text
client ──sealed──▶ relay ──sealed──▶ gateway ──▶ picture server
```

| | Relay | Gateway | Picture server |
|---|---|---|---|
| Client address | yes | no | no |
| Picture and its address | no | yes | yes |

This holds only while different operators run relay and gateway.

## HTTP

Every request needs `Authorization: Bearer <token>`; without it the answer is `404`.

| | |
|---|---|
| `POST /` | `message/ohttp-chunked-req`, at most 16 KB, with a `GET` inside |
| `GET /keys` | Signed key list, see [ohttp/signed](https://github.com/yoka-project/ohttp/blob/main/docs/protocol.md#signed-keys) |

Sealed answers:

| Status | |
|---|---|
| `200` | The picture, padded to a multiple of 32 KB |
| `403` | Not a `GET`, with a body, or an address that is not allowed |
| `404` | `404` or `410` from the server |
| `413` | Above 5 MB |
| `415` | Not a picture |
| `429` | More than 600 requests in 60 s to one host |
| `502` | Any other failure |

A picture that breaks off or grows above 5 MB ends without its last chunk.

Open answers: `400` for broken messages, `400` with `ohttp-key` for unknown keys, `415` for other content types.

## Rules

| | |
|---|---|
| Addresses | `http` on 80, `https` on 443, public host names |
| Refused | IP addresses, user names, `internal`, `local`, `localhost`, `REFUSED`, and everything below them |
| Redirects | At most 5, each checked again |
| Sent to the server | `User-Agent: Mozilla/5.0`, `Accept: image/*` |
| Kept | No logs, no cache, no storage |

## Configuration

| Name | Kind | |
|---|---|---|
| `KEYS` | secret | Private keys, at most two, separated by commas |
| `PUBLISHED` | secret | Signed key list |
| `TOKENS` | secret | Tokens of relays, separated by commas |
| `REFUSED` | variable | Domains never fetched, separated by commas: at least those of relay and gateway |

The gateway does not start when a value is damaged or `PUBLISHED` names none of `KEYS`.

## Run

Make the keys first, in a folder that is backed up:

```sh
ohttp-gateway rotate ~/ohttp-keys
```

`root` is the public key clients trust.

`gateway.env` holds the configuration as `NAME=value` lines. Variables of the environment win.

Program for Linux, macOS and Windows, `amd64` and `arm64`, from the [releases](https://github.com/yoka-project/ohttp-gateway/releases):

```sh
curl -L https://github.com/yoka-project/ohttp-gateway/releases/latest/download/ohttp-gateway-linux-amd64.tar.gz | tar -xz ohttp-gateway
./ohttp-gateway -env gateway.env -listen 127.0.0.1:8080
```

With Go:

```sh
go install github.com/yoka-project/ohttp-gateway/cmd/ohttp-gateway@latest
```

Docker:

```sh
docker run --env-file gateway.env -p 127.0.0.1:8080:8080 ghcr.io/yoka-project/ohttp-gateway
```

| Image | |
|---|---|
| `latest`, `0.1`, `0.1.0` | Releases |
| `edge` | `main` |

| Flag | Name | |
|---|---|---|
| `-listen` | `LISTEN` | Address, default `127.0.0.1:8080`; `:8080` in the image |
| `-env` | | Configuration file |
| `-version` | | |

The program speaks HTTP. A proxy in front of it holds the certificate.

Check where a download or an image comes from:

```sh
gh attestation verify ohttp-gateway-linux-amd64.tar.gz --repo yoka-project/ohttp-gateway
gh attestation verify oci://ghcr.io/yoka-project/ohttp-gateway:latest --repo yoka-project/ohttp-gateway
```

Pictures are fetched directly, never through a proxy. Addresses that are private, loopback, link-local or reserved are refused after the name is resolved.

## Deploy to Cloudflare Workers

Needs a Workers Paid plan.

1. Make the keys: `ohttp-gateway rotate ~/ohttp-keys`

2. Set the secrets once:

   ```sh
   cd cmd/worker
   npx wrangler secret put KEYS < ~/ohttp-keys/keys
   npx wrangler secret put PUBLISHED < ~/ohttp-keys/published
   openssl rand -base64 32 | npx wrangler secret put TOKENS
   ```

3. Deploy:

   ```sh
   make deploy DOMAIN=gateway.example REFUSED=example VERSION=v0.1.0
   make probe DOMAIN=gateway.example
   ```

4. Check that the address of the client does not arrive. `cf-connecting-ip` must not be yours:

   ```sh
   npx wrangler tail ohttp-gateway --format json | jq '.event.request.headers'
   ```

GitHub Actions does step 3 for every release once `DOMAIN` is set. Variables belong to the repository, secrets to the environment `production`:

| Name | Kind | |
|---|---|---|
| `DOMAIN` | variable | Custom domain of the gateway |
| `REFUSED` | variable | As above |
| `CLOUDFLARE_ACCOUNT_ID` | secret | |
| `CLOUDFLARE_API_TOKEN` | secret | Template **Edit Cloudflare Workers** |

Roll back: run the workflow **Deploy** with an earlier tag.

## Keys

`DHKEM(X25519, HKDF-SHA256)`, `HKDF-SHA256`, `AES-128-GCM`. The list is valid for 120 days; change it every 90.

1. `ohttp-gateway rotate ~/ohttp-keys`
2. Set `KEYS` from the file `keys`, wait some minutes, set `PUBLISHED` from the file `published`.
3. After 7 days: `ohttp-gateway retire ~/ohttp-keys`, set `KEYS`.

The folder holds `root`, the signing key. It belongs neither in a repository nor on the server.

## Library

`gateway.New` returns an `http.Handler`; [ohttp/server](https://github.com/yoka-project/ohttp/blob/main/docs/server.md) and [ohttp/worker](https://github.com/yoka-project/ohttp/blob/main/docs/worker.md) run it. On a server its transport is `server.PublicWeb()`.

## Development

```sh
make check
make race
npm ci --prefix e2e && make e2e
make dist
make image
```

`make e2e` runs client, relay, gateway and a picture server in the Workers runtime.

## Release

1. Add the notes under `Unreleased` in [CHANGELOG.md](CHANGELOG.md).
2. `make release`, or `make release BUMP=minor` for breaking changes and features.

The tag starts tests, the image, the GitHub release with the programs, and the deployment, in this order.

Once, after the first image: make the [package](https://github.com/orgs/yoka-project/packages/container/ohttp-gateway/settings) public.

## License

[Apache-2.0](LICENSE)
