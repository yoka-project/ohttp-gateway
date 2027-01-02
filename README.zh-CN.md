# ohttp-gateway

[![CI](https://github.com/yoka-project/ohttp-gateway/actions/workflows/ci.yml/badge.svg)](https://github.com/yoka-project/ohttp-gateway/actions/workflows/ci.yml)

用 Go 与 TypeScript 编写的 Oblivious HTTP 网关，仅用于代取远程图片。接收来自 [ohttp-relay](https://github.com/yoka-project/ohttp-relay) 的密文请求，无法得知发起请求的客户端地址。

[English](README.md) | 简体中文

## 工作原理

```text
客户端 ──密文──▶ 中继 ──密文──▶ 网关 ──▶ 图片服务器
```

| | 中继 | 网关 | 图片服务器 |
|---|---|---|---|
| 客户端地址 | 看到 | 看不到 | 看不到 |
| 图片和网址 | 看不到 | 看到 | 看到 |

上述隐私边界仅在中继与网关由不同运营方独立运行时成立。

网关只抓取图片，不转发客户端的任何请求头，不写日志，也不做缓存或持久化存储。

## HTTP 接口

所有请求必须携带与 `TOKENS` 中某一项匹配的 `Authorization: Bearer <令牌>`，未通过鉴权的请求一律返回 `404`。

| 路径 | 行为 |
|---|---|
| `POST /` | 接收 `message/ohttp-chunked-req`（最大 16 KB），内层仅允许无正文的 `GET` 请求 |
| `GET /keys` | 返回签名的公钥列表（`application/vnd.yoka.signed-ohttp-keys`，格式见 [ohttp/signed](https://github.com/yoka-project/ohttp/blob/main/docs/protocol.md#signed-keys)） |

加密应答（位于 OHTTP 响应流内）：

| 状态码 | 含义 |
|---|---|
| `200` | 图片内容，按 32 KB 的整数倍补齐 |
| `403` | 内层不是 `GET`、携带请求体，或目标网址不被允许 |
| `404` | 图片服务器返回 `404` 或 `410` |
| `413` | 图片超过 5 MB |
| `415` | 响应为空或不是图片 |
| `429` | 针对同一图片主机在 60 秒内超过 600 次请求 |
| `502` | 其他上游失败或跳转异常 |

若图片在传输中途断开或体积超过 5 MB，网关会直接截断响应而不发送最后一块。

明文应答：密文消息损坏返回 `400`；密钥不认识返回 `400` 及 `ohttp-key`（`application/problem+json`）；外层类型不对返回 `415`；中继令牌缺失或错误返回 `404`。

## 抓取规则与安全边界

| 维度 | 规则 |
|---|---|
| 允许网址 | `http`（80 端口）、`https`（443 端口），公开的含点主机名 |
| 拒绝目标 | IP 字面量、带用户名的 URL、`internal`、`local`、`localhost`、`REFUSED` 及其全部子域名 |
| 网络隔离 | 直接建连（不走代理）；域名解析后拒绝内网、回环、链路本地、云元数据与保留地址（Go 服务器使用 `server.PublicWeb`，Cloudflare Workers 使用 `global_fetch_strictly_public`，Vercel/AWS Lambda 适配器均内置公网 IP 校验） |
| 重定向 | 最多 5 次；每次跳转清除 `Referer`，并重新校验目标主机与限流 |
| 上游请求头 | 仅发送 `User-Agent: Mozilla/5.0` 和 `Accept: image/*`；在 Cloudflare Workers 上另有 `X-Real-IP: 192.0.2.1`，Cloudflare 会将它写入同一 zone 内 Worker 收到的 `CF-Connecting-IP` |
| 时间限制 | 等待服务器开始应答最多 20 秒，整个请求最多 60 秒 |
| 数据留存 | 不写日志、不缓存、不存储 |

## 配置

| 名称 | 类型 | 说明 |
|---|---|---|
| `KEYS` | Secret | OHTTP 私钥，逗号分隔（轮换期间最多两把） |
| `PUBLISHED` | Secret | Base64 编码的签名公钥列表 |
| `TOKENS` | Secret | 允许接入的中继令牌，逗号分隔 |
| `REFUSED` | 变量 | 禁止抓取的域名，逗号分隔（至少包含中继与网关自身域名） |

仅程序与 Docker 模式支持的参数：

| 参数 | 环境变量 | 说明 |
|---|---|---|
| `-listen` | `LISTEN` | 监听地址（默认 `127.0.0.1:8080`，Docker 镜像内默认 `:8080`） |
| `-env` | | `NAME=value` 配置文件（环境变量优先级高于文件） |
| `-version` | | 输出版本并退出 |

若 `TOKENS` 为空、密钥或 `PUBLISHED` 损坏，或 `PUBLISHED` 与 `KEYS` 中任意私钥不匹配，网关会拒绝启动。

## 快速开始

### 1. 生成密钥

在可信且有备份的本地机器上执行（不要把 `root` 签名私钥上传到服务器或代码仓库）：

```sh
ohttp-gateway rotate ~/ohttp-keys
```

该命令会生成 `root`（签名私钥种子）、`keys` 和 `published`，并在终端打印客户端信任的 `root` 公钥。

### 2. 启动网关

#### 二进制程序

[Releases](https://github.com/yoka-project/ohttp-gateway/releases) 提供 Linux、macOS 和 Windows（`amd64`、`arm64`）的独立可执行文件及压缩包：

```sh
curl -fL https://github.com/yoka-project/ohttp-gateway/releases/latest/download/ohttp-gateway-linux-amd64 -o ohttp-gateway
chmod +x ohttp-gateway
./ohttp-gateway -env gateway.env -listen 127.0.0.1:8080
```

或使用 Go（1.27+）安装：

```sh
go install github.com/yoka-project/ohttp-gateway/cmd/ohttp-gateway@latest
```

#### Docker

```sh
docker run --env-file gateway.env -p 127.0.0.1:8080:8080 ghcr.io/yoka-project/ohttp-gateway
```

| 镜像标签 | 来源 |
|---|---|
| `latest`、`0.1`、`0.1.0` | 正式发布版本 |
| `edge` | `main` 分支 |

#### 验证构建来源

```sh
gh attestation verify ohttp-gateway --repo yoka-project/ohttp-gateway
gh attestation verify oci://ghcr.io/yoka-project/ohttp-gateway:latest --repo yoka-project/ohttp-gateway
```

#### Serverless（Cloudflare Workers、Vercel、AWS Lambda）

`ts/` 目录提供零运行时依赖的纯 TypeScript + 原生 Web Crypto 实现（gzip 约 9 KB），支持 **Cloudflare Workers 免费版与付费版**、**Vercel** 与 **AWS Lambda（Function URL 流式）**：

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/yoka-project/ohttp-gateway/tree/main/ts)
[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fyoka-project%2Fohttp-gateway&root-directory=ts%2Fplatforms%2Fvercel&env=KEYS,PUBLISHED,TOKENS,REFUSED&project-name=ohttp-gateway)
[![Deploy to Koyeb](https://www.koyeb.com/static/images/deploy/button.svg)](https://app.koyeb.com/deploy?type=docker&name=ohttp-gateway&image=ghcr.io%2Fyoka-project%2Fohttp-gateway%3Alatest&ports=8080%3Bhttp%3B%2F&env%5BLISTEN%5D=%3A8080&env%5BKEYS%5D=&env%5BPUBLISHED%5D=&env%5BTOKENS%5D=&env%5BREFUSED%5D=)

手动 Cloudflare Workers CLI 部署：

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

## 密钥轮换周期

加密套件：`DHKEM(X25519, HKDF-SHA256)`、`HKDF-SHA256`、`AES-128-GCM`。签名公钥列表有效期为 120 天，建议每 90 天轮换一次：

1. 执行 `ohttp-gateway rotate ~/ohttp-keys`
2. 先用 `~/ohttp-keys/keys` 更新 `KEYS`，等待几分钟生效后，再用 `~/ohttp-keys/published` 更新 `PUBLISHED`
3. 7 天后执行 `ohttp-gateway retire ~/ohttp-keys`，再次更新 `KEYS`

## 部署指南

完整的跨平台部署文档见 [部署指南总览](docs/deploy/README.zh-CN.md)（[English](docs/deploy/README.md)）：

- Serverless（TypeScript）：[Cloudflare Workers](docs/deploy/cloudflare.zh-CN.md)、[Vercel](docs/deploy/vercel.zh-CN.md)、[AWS Lambda](docs/deploy/aws-lambda.zh-CN.md)
- 容器与服务器（Go）：[Koyeb](docs/deploy/koyeb.zh-CN.md)、[Google Cloud Run](docs/deploy/cloud-run.zh-CN.md)、[Render](docs/deploy/render.zh-CN.md)、[Docker](docs/deploy/docker.zh-CN.md)、[Linux 服务器](docs/deploy/linux.zh-CN.md)
- [部署验证、90 天密钥轮换、令牌轮换与故障排查](docs/deploy/operations.zh-CN.md)

## 多语言实现与目录结构

```text
.                   Go 实现（标准库 Handler、CLI 密钥工具、二进制与 Docker 镜像）
ts/src              TypeScript 原生 Web Crypto OHTTP/HPKE/BHTTP 核心（零运行时依赖）
ts/platforms        Cloudflare Workers、Vercel、AWS Lambda 平台适配器
deploy/             容器与系统服务编排清单（Render、Docker Compose、systemd）
e2e/                Workers 运行时（miniflare）跨实现全链路端到端测试
docs/deploy/        中英文统一部署文档
```

`gateway.New` 返回标准 `http.Handler`，由 [ohttp/server](https://github.com/yoka-project/ohttp/blob/main/docs/server.md)（搭配 `server.PublicWeb()`）承载运行。

## 开发

```sh
npm ci --prefix ts
make check
make race
npm ci --prefix ../ohttp-relay/ts && npm ci --prefix e2e && make e2e
make dist
make image
```

`make e2e` 需要将 [ohttp-relay](https://github.com/yoka-project/ohttp-relay) 检出到本仓库的同级目录，在 Workers 运行时（`miniflare`）中运行完整的客户端、中继、网关与测试图片服务器。

## 发版

1. 在 [CHANGELOG.md](CHANGELOG.md) 的 `## Unreleased` 下补充变更说明。
2. 运行 `make release`（新增功能或不兼容变更使用 `make release BUMP=minor`）。

推送标签后将依次触发单元测试、端到端测试、镜像构建、带来源证明的 GitHub Release 以及 Workers 部署（需配置 `DOMAIN`）。

首次推送镜像后，需前往[容器包设置](https://github.com/orgs/yoka-project/packages/container/ohttp-gateway/settings)将其设为公开（仅需一次）。

## 许可

[Apache-2.0](LICENSE)
