# ohttp-gateway

[![CI](https://github.com/yoka-project/ohttp-gateway/actions/workflows/ci.yml/badge.svg)](https://github.com/yoka-project/ohttp-gateway/actions/workflows/ci.yml)

Go 写的 Oblivious HTTP 网关，只取图片。接收 [ohttp-relay](https://github.com/yoka-project/ohttp-relay) 转来的密文请求。

[English](README.md) | 简体中文

```text
客户端 ──密文──▶ 中继 ──密文──▶ 网关 ──▶ 图片服务器
```

| | 中继 | 网关 | 图片服务器 |
|---|---|---|---|
| 客户端地址 | 看到 | 看不到 | 看不到 |
| 图片和网址 | 看不到 | 看到 | 看到 |

中继和网关由不同的运营方运行时才成立。

## 接口

每个请求都要带 `Authorization: Bearer <令牌>`，否则返回 `404`。

| | |
|---|---|
| `POST /` | `message/ohttp-chunked-req`，最大 16 KB，内层是 `GET` |
| `GET /keys` | 签名的公钥列表，格式见 [ohttp/signed](https://github.com/yoka-project/ohttp/blob/main/docs/protocol.md#signed-keys) |

加密的应答：

| 状态 | |
|---|---|
| `200` | 图片，补齐到 32 KB 的整数倍 |
| `403` | 不是 `GET`、带正文，或网址不允许 |
| `404` | 服务器返回 `404` 或 `410` |
| `413` | 超过 5 MB |
| `415` | 不是图片 |
| `429` | 对一个主机 60 秒内超过 600 次 |
| `502` | 其他失败 |

图片中途断开或超过 5 MB 时，不发送最后一块。

不加密的应答：消息损坏返回 `400`；密钥不认识返回 `400` 和 `ohttp-key`；类型不对返回 `415`。

## 规则

| | |
|---|---|
| 网址 | `http` 的 80 端口、`https` 的 443 端口，公开的主机名 |
| 拒绝 | IP 地址、用户名、`internal`、`local`、`localhost`、`REFUSED`，以及它们的子域名 |
| 跳转 | 最多 5 次，每次重新检查 |
| 发给服务器的头 | `User-Agent: Mozilla/5.0`、`Accept: image/*` |
| 留存 | 不写日志，不缓存，不保存 |

## 配置

| 名称 | 类型 | |
|---|---|---|
| `KEYS` | Secret | 私钥，最多两把，逗号隔开 |
| `PUBLISHED` | Secret | 签名的公钥列表 |
| `TOKENS` | Secret | 中继的令牌，逗号隔开 |
| `REFUSED` | 变量 | 不访问的域名，逗号隔开；至少包含中继和网关的域名 |

内容损坏，或 `PUBLISHED` 与 `KEYS` 对不上时不启动。

## 部署

需要 Workers Paid 套餐。

1. 在仓库以外的目录生成密钥并备份：

   ```sh
   make rotate KEYS=~/ohttp-keys
   ```

   `root` 是客户端信任的公钥。

2. 写入 Secret，只需一次：

   ```sh
   cd cmd/worker
   npx wrangler secret put KEYS < ~/ohttp-keys/keys
   npx wrangler secret put PUBLISHED < ~/ohttp-keys/published
   openssl rand -base64 32 | npx wrangler secret put TOKENS
   ```

3. 部署：

   ```sh
   make deploy DOMAIN=gateway.example REFUSED=example VERSION=v0.1.0
   make probe DOMAIN=gateway.example
   ```

4. 确认收不到客户端地址。`cf-connecting-ip` 不能是你的 IP：

   ```sh
   npx wrangler tail ohttp-gateway --format json | jq '.event.request.headers'
   ```

每次发版时 GitHub Actions 执行第 3 步，配置取自 `production` 环境：

| 名称 | 类型 | |
|---|---|---|
| `DOMAIN` | 变量 | 网关的自定义域名 |
| `REFUSED` | 变量 | 同上 |
| `CLOUDFLARE_ACCOUNT_ID` | Secret | |
| `CLOUDFLARE_API_TOKEN` | Secret | 模板 **Edit Cloudflare Workers** |

回退：用旧标签运行 **Deploy** 流水线。

## 密钥

`DHKEM(X25519, HKDF-SHA256)`、`HKDF-SHA256`、`AES-128-GCM`。公钥列表有效 120 天，每 90 天更换。

1. `make rotate KEYS=~/ohttp-keys`
2. 写入 `KEYS`，等几分钟，再写入 `PUBLISHED`。
3. 7 天后运行 `make retire KEYS=~/ohttp-keys`，再写入 `KEYS`。

目录里的 `root` 是签名私钥，不放进仓库，也不放到平台上。

## 其他平台

`gateway.New` 返回 `http.Handler`。

```go
handler, err := gateway.New(os.Getenv, transport, allow)
```

| | |
|---|---|
| `transport` | 有时限、不走代理的 `http.RoundTripper`；拨号时拒绝内网、回环、链路本地和元数据地址 |
| `allow` | 限流：`func(ctx context.Context, key string) bool` |

## 开发

```sh
make check
make race
npm ci --prefix e2e && make e2e
```

`make e2e` 在 Workers 运行时里跑客户端、中继、网关和图片服务器。

## 发版

1. 在 [CHANGELOG.md](CHANGELOG.md) 的 `Unreleased` 下写说明。
2. `make release`；不兼容的改动和新功能用 `make release BUMP=minor`。

标签依次触发测试、部署和 GitHub Release。

## 许可

[Apache-2.0](LICENSE)
