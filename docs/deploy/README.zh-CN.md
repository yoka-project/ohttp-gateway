# ohttp-gateway 部署指南

[English](README.md) | 简体中文

`ohttp-gateway` 同时提供两套等价实现，方便你按需部署到任意 Serverless 平台或容器 / VPS 主机：

- **TypeScript（`ts/`）** — 零运行时依赖的原生 Web Crypto 实现（完整支持 RFC 9180 HPKE `X25519 + HKDF-SHA256 + AES-128-GCM`、RFC 9292 BHTTP、分块 OHTTP draft-08，gzip 约 9 KB），支持 **Cloudflare Workers（免费版与付费版）**、**Vercel**、**AWS Lambda** 与 **Netlify Edge Functions**。
- **Go（仓库根目录）** — 独立静态二进制与 `distroless` 镜像（`ghcr.io/yoka-project/ohttp-gateway`），支持 **Koyeb**、**Google Cloud Run**、**Render**、**Docker / Docker Compose** 与 **Linux 服务器**。

> **隐私边界：** 请先于 [ohttp-relay](https://github.com/yoka-project/ohttp-relay) 部署网关，并将中继与网关部署在**不同云服务商或不同独立账号**下。生产环境切勿将两者放在同一个 Cloudflare Zone 或同一台主机上。

## 第一步：在本地生成密钥

请在可信且有离线备份的本地机器上执行（切勿将 `~/ohttp-keys/root` 上传到云平台或 Git 仓库）：

```sh
go install github.com/yoka-project/ohttp-gateway/cmd/ohttp-gateway@latest
ohttp-gateway rotate ~/ohttp-keys
```

输出示例：

```text
key   0
until 2027-05-02
root  <base64-ed25519-public-key>
```

| 内容 | 敏感级别 | 用途 |
|---|---|---|
| `~/ohttp-keys/root` 文件 | **离线绝密** | Ed25519 根签名私钥种子。妥善离线备份，严禁上传。 |
| 终端打印的 `root` | 公开 | 客户端信任的 Ed25519 公钥（填进 Yoka Mail 客户端）。 |
| `~/ohttp-keys/keys` | 服务端 Secret | 逗号分隔的 OHTTP 私钥（写入 `KEYS`）。 |
| `~/ohttp-keys/published` | 服务端 Secret | Base64 编码的签名公钥列表（写入 `PUBLISHED`，有效期 120 天）。 |

再生成一个供中继使用的共享令牌：

```sh
openssl rand -base64 32
```

## 配置项说明

| 名称 | 必填 | 默认值 | 说明 |
|---|---|---|---|
| `KEYS` | 是 | — | `~/ohttp-keys/keys` 文件内容（逗号分隔）。 |
| `PUBLISHED` | 是 | — | `~/ohttp-keys/published` 文件内容（单行 Base64）。 |
| `TOKENS` | 是 | — | 允许接入的中继令牌，逗号分隔；鉴权失败一律返回 `404`。 |
| `REFUSED` | 建议必填 | 空 | 禁止抓取的域名列表（含其所有子域名），至少填入中继和网关自身域名（如 `relay.example,gateway.example`）。 |
| `LISTEN` | 否（仅 Go） | `127.0.0.1:8080`（Docker 内 `:8080`） | 服务监听地址（`-listen` 参数优先级高于 `LISTEN`）。 |

## 平台支持矩阵与一键部署

| 平台 | 运行实现 | 免费套餐支持 | SSRF 防护 | 一键部署 | 详细文档 |
|---|---|---|---|---|---|
| **Cloudflare Workers** | TypeScript（`ts/platforms/cloudflare`） | 支持（Free 与 Paid，约 9 KB） | `global_fetch_strictly_public`（运行时强制隔离） | [![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/yoka-project/ohttp-gateway/tree/main/ts/platforms/cloudflare) | [Cloudflare](cloudflare.zh-CN.md) |
| **Vercel** | TypeScript（`ts/platforms/vercel`） | 支持（Hobby Fluid Compute，20 MB 流式） | 自定义 `undici` DNS 建连校验拦截内网 IP | [![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fyoka-project%2Fohttp-gateway&root-directory=ts%2Fplatforms%2Fvercel&env=KEYS,PUBLISHED,TOKENS,REFUSED&project-name=ohttp-gateway) | [Vercel](vercel.zh-CN.md) |
| **AWS Lambda** | TypeScript（`ts/platforms/aws-lambda`） | 支持（100 万次/月，流式 Function URL） | 自定义 `undici` DNS 建连校验拦截内网 IP | SAM（`template.yaml`） | [AWS Lambda](aws-lambda.zh-CN.md) |
| **Koyeb** | Go Docker（`ghcr.io`） | 支持（1 个免费服务） | `server.PublicWeb()` 建连拦截 | [![Deploy to Koyeb](https://www.koyeb.com/static/images/deploy/button.svg)](https://app.koyeb.com/deploy?type=docker&name=ohttp-gateway&image=ghcr.io%2Fyoka-project%2Fohttp-gateway%3Alatest&ports=8080%3Bhttp%3B%2F&env%5BLISTEN%5D=%3A8080&env%5BKEYS%5D=&env%5BPUBLISHED%5D=&env%5BTOKENS%5D=&env%5BREFUSED%5D=) | [Koyeb](koyeb.zh-CN.md) |
| **Netlify Edge** | TypeScript（`ts/platforms/netlify`） | 支持（免费 Edge Functions，50 ms CPU） | 平台沙箱 + `Deno.resolveDns` 公网校验 | Git 导入 / CLI | [Netlify](netlify.zh-CN.md) |
| **Google Cloud Run** | Go Docker（`ghcr.io`） | 支持（Always Free，1 GiB/月出站） | `server.PublicWeb()` 建连拦截 | CLI / 控制台 | [Cloud Run](cloud-run.zh-CN.md) |
| **Render** | Go Docker（`ghcr.io`） | 支持（闲置会休眠） | `server.PublicWeb()` 建连拦截 | Blueprint（`deploy/render/render.yaml`） | [Render](render.zh-CN.md) |
| **Docker / Compose** | Go Docker（`ghcr.io`） | 自托管 | `server.PublicWeb()` 建连拦截 | `compose.yaml` | [Docker](docker.zh-CN.md) |
| **Linux VPS** | Go 二进制 + systemd | 自托管 / Oracle 永久免费 | `server.PublicWeb()` 建连拦截 | 二进制 + Caddy/Nginx | [Linux](linux.zh-CN.md) |

## 运维与排障

- [部署验证、90 天密钥轮换、令牌轮换与故障排查](operations.zh-CN.md)
