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

## Deploy

Needs a Workers Paid plan.

1. Make the keys in a folder outside the repository and back it up:

   ```sh
   make rotate KEYS=~/ohttp-keys
   ```

   `root` is the public key clients trust.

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

GitHub Actions does step 3 for every release, from the environment `production`:

| Name | Kind | |
|---|---|---|
| `DOMAIN` | variable | Custom domain of the gateway |
| `REFUSED` | variable | As above |
| `CLOUDFLARE_ACCOUNT_ID` | secret | |
| `CLOUDFLARE_API_TOKEN` | secret | Template **Edit Cloudflare Workers** |

Roll back: run the workflow **Deploy** with an earlier tag.

## Keys

`DHKEM(X25519, HKDF-SHA256)`, `HKDF-SHA256`, `AES-128-GCM`. The list is valid for 120 days; change it every 90.

1. `make rotate KEYS=~/ohttp-keys`
2. Set `KEYS`, wait some minutes, set `PUBLISHED`.
3. After 7 days: `make retire KEYS=~/ohttp-keys`, set `KEYS`.

The folder holds `root`, the signing key. It belongs neither in the repository nor on the platform.

## Other platforms

`gateway.New` returns an `http.Handler`.

```go
handler, err := gateway.New(os.Getenv, transport, allow)
```

| | |
|---|---|
| `transport` | `http.RoundTripper` with a time limit, no proxy, and a dialer that refuses private, loopback, link-local and metadata addresses |
| `allow` | Rate limit: `func(ctx context.Context, key string) bool` |

## Development

```sh
make check
make race
npm ci --prefix e2e && make e2e
```

`make e2e` runs client, relay, gateway and a picture server in the Workers runtime.

## Release

1. Add the notes under `Unreleased` in [CHANGELOG.md](CHANGELOG.md).
2. `make release`, or `make release BUMP=minor` for breaking changes and features.

The tag starts tests, deployment and the GitHub release, in this order.

## License

[Apache-2.0](LICENSE)
