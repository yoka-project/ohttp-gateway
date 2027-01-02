# 部署 ohttp-gateway

[English](README.md) | 简体中文

先部署网关，再部署[中继](https://github.com/yoka-project/ohttp-relay/blob/main/docs/deploy/README.zh-CN.md)。中继和网关要放在不同账号或不同云服务商，不要放在同一台主机。

## 1. 生成密钥

在自己的电脑上运行：

```sh
go install github.com/yoka-project/ohttp-gateway/cmd/ohttp-gateway@latest
ohttp-gateway rotate ~/ohttp-keys
(umask 077 && openssl rand -base64 32 | tr -d '\n' > ~/ohttp-keys/token)
```

| `~/ohttp-keys` 中的文件 | 用在哪里 |
|---|---|
| `keys` | 网关的 `KEYS` |
| `published` | 网关的 `PUBLISHED` |
| `token` | 网关的 `TOKENS`，中继的 `TOKEN` |
| `root` | 只做离线备份，不要上传 |

记下 `rotate` 打印的 `root`，在 Yoka Mail 中添加中继时要填。

## 2. 选择平台

| 平台 | 免费套餐 | 部署 | 步骤 |
|---|---|---|---|
| Cloudflare Workers | 支持 | [![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/yoka-project/ohttp-gateway/tree/main/ts) | [Cloudflare](cloudflare.zh-CN.md) |
| Vercel | 支持 | [![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fyoka-project%2Fohttp-gateway&root-directory=ts%2Fplatforms%2Fvercel&env=KEYS,PUBLISHED,TOKENS,REFUSED&project-name=ohttp-gateway) | [Vercel](vercel.zh-CN.md) |
| AWS Lambda | 支持 | SAM（`template.yaml`） | [AWS Lambda](aws-lambda.zh-CN.md) |
| Koyeb | 支持，闲置时休眠 | [![Deploy to Koyeb](https://www.koyeb.com/static/images/deploy/button.svg)](https://app.koyeb.com/deploy?type=docker&name=ohttp-gateway&image=ghcr.io%2Fyoka-project%2Fohttp-gateway%3Alatest&ports=8080%3Bhttp%3B%2F&env%5BLISTEN%5D=%3A8080&env%5BKEYS%5D=&env%5BPUBLISHED%5D=&env%5BTOKENS%5D=&env%5BREFUSED%5D=) | [Koyeb](koyeb.zh-CN.md) |
| Google Cloud Run | 支持，每月 1 GiB 出站流量 | CLI / 控制台 | [Cloud Run](cloud-run.zh-CN.md) |
| Render | 支持，闲置时休眠 | Blueprint（`deploy/render/render.yaml`） | [Render](render.zh-CN.md) |
| Docker / Compose | 自托管 | `compose.yaml` | [Docker](docker.zh-CN.md) |
| Linux VPS | 自托管 | 二进制 + Caddy/Nginx | [Linux](linux.zh-CN.md) |

## 3. 检查

[部署验证](operations.zh-CN.md#部署验证)

## 配置项

| 名称 | 必填 | 默认值 | 说明 |
|---|---|---|---|
| `KEYS` | 是 | — | `~/ohttp-keys/keys` 文件内容（逗号分隔）。 |
| `PUBLISHED` | 是 | — | `~/ohttp-keys/published` 文件内容（单行 Base64）。 |
| `TOKENS` | 是 | — | 允许接入的中继令牌，逗号分隔；鉴权失败一律返回 `404`。 |
| `REFUSED` | 建议必填 | 空 | 禁止抓取的域名列表（含其所有子域名），至少填入中继和网关自身域名（如 `relay.example,gateway.example`）。 |
| `LISTEN` | 否（仅 Go） | `127.0.0.1:8080`（Docker 内 `:8080`） | 服务监听地址（`-listen` 参数优先级高于 `LISTEN`）。 |
