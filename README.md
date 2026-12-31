# ohttp-gateway

The gateway of [Yoka Mail](https://github.com/yoka-project/yoka)'s Oblivious HTTP. It fetches the pictures of a letter without knowing who reads it; [ohttp-relay](https://github.com/yoka-project/ohttp-relay) knows who asks, but not for what.

English | [简体中文](README.zh-CN.md)

- Pictures only: `GET`, public hosts, at most 5 MB, every redirect checked.
- The picture server sees the gateway, two fixed headers, and nothing of the reader.
- Answers are padded, so their size says little. No logs, no cache, no storage.
- An ordinary `http.Handler`: on Cloudflare Workers today, on any server later.

The two parts know less than one only when different people run them. While Yoka runs both, a sender cannot see your address, but Yoka could match the two.

## Development

```sh
make check
(cd e2e && npm ci) && make e2e
```

[Docs](docs/README.md) · [Deploy to Cloudflare](docs/guides/cloudflare.md) · [Move to a server](docs/guides/server.md) · [Security](docs/standards/security.md)
