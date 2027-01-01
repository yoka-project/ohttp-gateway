# ohttp-gateway 部署指南

[English](deploy.md) | 简体中文

本文档介绍 `ohttp-gateway` 的密钥生成、Cloudflare Workers 部署、Linux 服务器（反向代理 + systemd）部署、Docker / Docker Compose 部署，以及密钥轮换、令牌轮换、验证与故障排查。

## 前置条件

1. **先于 [ohttp-relay](https://github.com/yoka-project/ohttp-relay) 部署网关** — 中继需要填入网关的 HTTPS 地址以及网关 `TOKENS` 中的一个令牌。
2. **支持 HTTPS 的自定义域名** — 例如 `https://gateway.example`。
3. **一台可信且有备份的本地机器用于管理密钥** — `ohttp-gateway rotate` 会生成离线 Ed25519 根签名私钥（`root`），该文件须妥善备份，切勿放在网关服务器或代码仓库中。
4. **独立运营方（生产环境隐私前提）** — 要保证 Oblivious HTTP 的隐私边界，中继与网关必须由不同运营方、不同账号独立运行。在 Cloudflare 上，生产环境不要将两者部署在同一个域名 Zone 下。

## 第一步：生成密钥与中继令牌

在本地安装 `ohttp-gateway`（从 [Releases](https://github.com/yoka-project/ohttp-gateway/releases) 下载，或运行 `go install github.com/yoka-project/ohttp-gateway/cmd/ohttp-gateway@latest`），然后执行：

```sh
ohttp-gateway rotate ~/ohttp-keys
```

输出示例：

```text
key   0
until 2027-05-01
root  <base64-ed25519-public-key>
```

`~/ohttp-keys` 目录中会生成以下文件（目录权限 `0700`，文件权限 `0600`）：

| 文件 | 敏感级别 | 用途 |
|---|---|---|
| `root` | **离线绝密** | Base64 编码的 Ed25519 **签名私钥种子**。请安全备份（如密码管理器或离线介质），**严禁**上传到网关服务器、Workers 或 Git 仓库。 |
| `keys` | 服务端 Secret | 逗号分隔的 HPKE 私钥（写入网关的 `KEYS`）。 |
| `published` | 服务端 Secret / 公钥列表 | Base64 编码的签名公钥列表，有效期 120 天（写入网关的 `PUBLISHED`）。 |

> **切勿混淆两个 `root`：** 目录里的 `~/ohttp-keys/root` **文件**是签名私钥种子；命令**终端打印**的 `root` 才是分发给客户端信任的 Ed25519 **公钥**（例如填入 Yoka Mail 的「设置 → 隐私与安全 → 添加中继」）。

生成一个供中继使用的共享令牌：

```sh
openssl rand -base64 32
```

将该令牌安全交付给 `ohttp-relay` 的运营方。

## 配置项说明

| 名称 | 必填 | 默认值 | 说明 |
|---|---|---|---|
| `KEYS` | 是 | — | 来自 `~/ohttp-keys/keys` 的 OHTTP 私钥，逗号分隔（平时 1 把，轮换期间 2 把）。 |
| `PUBLISHED` | 是 | — | 来自 `~/ohttp-keys/published` 的 Base64 签名公钥列表。其中至少须包含 `KEYS` 中某把私钥对应的公钥配置。 |
| `TOKENS` | 是 | — | 允许的共享令牌，逗号分隔；通过 `Authorization: Bearer <token>` 校验，不匹配一律返回 `404`。 |
| `REFUSED` | 建议必填 | 空 | 拒绝抓取的域名列表（含其所有子域名），逗号分隔。至少填入中继和网关的域名（如 `example.com` 或 `relay.example,gateway.example`）。 |
| `LISTEN` | 否 | `127.0.0.1:8080`（Docker 内为 `:8080`） | 服务监听地址（`-listen` 命令行参数优先级高于 `LISTEN`）。 |

配置文件（`-env gateway.env`）采用每行 `NAME=value` 格式（忽略空行和 `#` 注释，不会去除引号）。系统环境变量优先级高于配置文件。

网关内置的运行限制：

- 外层 OHTTP 请求体上限：16 KB
- 抓取图片体积上限：5 MB（加密应答按 32 KB 整数倍补齐）
- 重定向限制：最多 5 跳，每跳清除 `Referer` 并重新校验主机与限流
- 限流：针对每个目标图片主机每 60 秒最多 600 次
- 超时：请求头 10 秒、上游建连 10 秒、上游响应头 20 秒、整个请求 60 秒
- SSRF 防护：直接对外建连（忽略 HTTP 代理环境变量）；DNS 解析后拒绝内网、回环、链路本地、云元数据与保留 IP 段

---

## 方式一：Cloudflare Workers

`cmd/worker` 将 `ohttp-gateway` 编译为 WebAssembly（`wasip1/wasm`）并运行在 Cloudflare Workers 上。`wrangler.jsonc` 默认开启 `global_fetch_strictly_public`，关闭 `workers_dev`、`preview_urls` 与 `observability`，并绑定了限流器 `LIMIT`（每个目标主机每 60 秒 600 次）。

### 环境要求

- Cloudflare **Workers Paid** 套餐
- 自定义域名（如 `gateway.example`）已托管在 Cloudflare
- 本地需安装 Go 1.27+ 与 Node.js 24+

### 手动部署

1. 登录 `wrangler`：

   ```sh
   npx wrangler login
   ```

2. 写入 Secrets（在 `cmd/worker` 目录下执行，首次或轮换时执行）：

   ```sh
   cd cmd/worker
   npx wrangler secret put KEYS < ~/ohttp-keys/keys
   npx wrangler secret put PUBLISHED < ~/ohttp-keys/published
   openssl rand -base64 32 | tee /dev/tty | npx wrangler secret put TOKENS
   cd ../..
   ```

   保存终端输出的令牌以配置给 `ohttp-relay`（或直接把已生成的令牌管道传入 `wrangler secret put TOKENS`）。

3. 构建 Wasm 并部署：

   ```sh
   make deploy DOMAIN=gateway.example REFUSED=example VERSION=v0.1.0
   ```

   请将 `REFUSED=example` 替换为覆盖中继与网关域名的逗号分隔列表。

4. 验证未鉴权访问返回 `404`：

   ```sh
   make probe DOMAIN=gateway.example
   ```

5. 部署好 `ohttp-relay` 后，通过中继发起一次请求并检查网关收到的请求头，确认客户端 IP 未泄漏：

   ```sh
   npx wrangler tail ohttp-gateway --format json | jq '.event.request.headers'
   ```

   确认 `cf-connecting-ip` **不是**你自己的客户端 IP。

### 使用 GitHub Actions 自动部署

仓库自带 `.github/workflows/deploy.yml`。配置好 `DOMAIN` 后，每次推送 `v*` 标签时 `release.yml` 会自动触发部署。

1. 配置 **仓库变量**（*Settings → Secrets and variables → Actions → Variables*）：

   | 变量名 | 示例 |
   |---|---|
   | `DOMAIN` | `gateway.example` |
   | `REFUSED` | `relay.example,gateway.example` |

2. 新建名为 `production` 的 **Environment**（*Settings → Environments*），添加以下 **Secrets**：

   | Secret | 值 |
   |---|---|
   | `CLOUDFLARE_ACCOUNT_ID` | Cloudflare 账号 ID |
   | `CLOUDFLARE_API_TOKEN` | 使用 **Edit Cloudflare Workers** 模板创建的 API Token |

3. 使用 `wrangler secret put` 手动向 Worker 写入运行时 Secrets（`KEYS`、`PUBLISHED`、`TOKENS`）；GitHub Actions 不会保存或上传这些密钥。

4. 此后每次推送 `v*` 标签均会自动运行测试、发布二进制与 Docker 镜像，并完成 Workers 部署与探测。

### 回滚（Cloudflare Workers）

前往 *Actions → Deploy → Run workflow*，输入之前的发布标签（如 `v0.1.0`）手动运行即可回滚。

---

## 方式二：Linux 服务器（二进制 + systemd + 反向代理）

`ohttp-gateway` 程序仅提供明文 HTTP，生产环境需将其绑定到 `127.0.0.1:8080`，并在前面使用反向代理终结 TLS。

### 1. 安装二进制程序

```sh
curl -fLO https://github.com/yoka-project/ohttp-gateway/releases/latest/download/ohttp-gateway-linux-amd64
gh attestation verify ohttp-gateway-linux-amd64 --repo yoka-project/ohttp-gateway
sudo install -m 0755 ohttp-gateway-linux-amd64 /usr/local/bin/ohttp-gateway
```

（ARM64 服务器请替换为 `linux-arm64`。）

### 2. 创建系统用户与配置文件

```sh
sudo useradd --system --no-create-home --shell /usr/sbin/nologin ohttp-gateway
sudo install -d -m 0750 -o root -g ohttp-gateway /etc/ohttp-gateway
```

根据 `~/ohttp-keys/keys` 和 `~/ohttp-keys/published` 的内容创建 `/etc/ohttp-gateway/gateway.env`（**不要**将 `~/ohttp-keys/root` 复制到服务器上）：

```ini
KEYS=<keys 文件的内容>
PUBLISHED=<published 文件的内容>
TOKENS=<中继共享令牌>
REFUSED=relay.example,gateway.example
LISTEN=127.0.0.1:8080
```

收紧权限：

```sh
sudo chown root:ohttp-gateway /etc/ohttp-gateway/gateway.env
sudo chmod 0640 /etc/ohttp-gateway/gateway.env
```

### 3. 配置 systemd

创建 `/etc/systemd/system/ohttp-gateway.service`：

```ini
[Unit]
Description=ohttp-gateway
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=ohttp-gateway
Group=ohttp-gateway
ExecStart=/usr/local/bin/ohttp-gateway -env /etc/ohttp-gateway/gateway.env
Restart=on-failure
RestartSec=2s
TimeoutStopSec=65s
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ProtectHome=true
CapabilityBoundingSet=
RestrictAddressFamilies=AF_INET AF_INET6

[Install]
WantedBy=multi-user.target
```

启用并启动服务：

```sh
sudo systemctl daemon-reload
sudo systemctl enable --now ohttp-gateway
sudo systemctl status ohttp-gateway
```

### 4. 配置反向代理

分块 OHTTP 会流式返回最大 5 MB 的图片，反向代理需关闭缓冲与访问日志，并确保原样透传 `Authorization` 请求头。

#### Caddy

```caddyfile
gateway.example {
	log {
		output discard
	}
	reverse_proxy 127.0.0.1:8080 {
		flush_interval -1
	}
}
```

#### Nginx

```nginx
server {
    listen 443 ssl;
    listen [::]:443 ssl;
    http2 on;
    server_name gateway.example;

    ssl_certificate     /etc/letsencrypt/live/gateway.example/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/gateway.example/privkey.pem;

    access_log off;
    client_max_body_size 16k;

    location / {
        proxy_pass http://127.0.0.1:8080;
        proxy_http_version 1.1;
        proxy_set_header Connection "";

        proxy_request_buffering off;
        proxy_buffering off;
        proxy_read_timeout 65s;
        proxy_send_timeout 65s;
    }
}
```

说明：`ohttp-gateway` 通过 `server.PublicWeb()` 直接抓取图片，不需要设置 `CLIENT_HEADER`（网关按目标图片主机限流，不按客户端 IP），且会主动忽略 `HTTP_PROXY` / `HTTPS_PROXY` 环境变量。

---

## 方式三：Docker 与 Docker Compose

官方镜像（`ghcr.io/yoka-project/ohttp-gateway`）基于 `distroless/static-debian13:nonroot`，默认 `LISTEN=:8080` 并暴露 `8080` 端口。

### 验证并运行单容器

```sh
gh attestation verify oci://ghcr.io/yoka-project/ohttp-gateway:latest --repo yoka-project/ohttp-gateway

docker run -d \
  --name ohttp-gateway \
  --restart unless-stopped \
  --read-only \
  --cap-drop ALL \
  --security-opt no-new-privileges \
  --env-file /etc/ohttp-gateway/gateway.env \
  -e LISTEN=:8080 \
  -p 127.0.0.1:8080:8080 \
  ghcr.io/yoka-project/ohttp-gateway:latest
```

### Docker Compose（搭配 Caddy）

```yaml
services:
  gateway:
    image: ghcr.io/yoka-project/ohttp-gateway:latest
    restart: unless-stopped
    read_only: true
    cap_drop: [ALL]
    security_opt: [no-new-privileges:true]
    env_file: ./gateway.env
    environment:
      LISTEN: ":8080"

  caddy:
    image: caddy:2
    restart: unless-stopped
    ports:
      - "80:80"
      - "443:443"
    volumes:
      - ./Caddyfile:/etc/caddy/Caddyfile:ro
      - caddy_data:/data
    depends_on:
      - gateway

volumes:
  caddy_data:
```

此时 `Caddyfile` 中的上游地址改为 `gateway:8080`。

---

## 部署验证

1. **未鉴权请求返回 `404`：**

   ```sh
   curl -s -o /dev/null -w '%{http_code}\n' https://gateway.example/keys
   # 预期: 404
   ```

2. **携带令牌获取公钥返回 `200`：**

   ```sh
   curl -i -H "Authorization: Bearer <TOKEN>" https://gateway.example/keys
   ```

   应返回 `200 OK`、`Content-Type: application/vnd.yoka.signed-ohttp-keys` 及非空二进制内容。

3. **非法外层请求被正确拦截：**

   ```sh
   curl -s -o /dev/null -w '%{http_code}\n' \
     -X POST \
     -H "Authorization: Bearer <TOKEN>" \
     -H "Content-Type: text/plain" \
     https://gateway.example/
   # 预期: 415
   ```

4. **通过中继进行端到端检查：**

   将 `ohttp-relay` 配置好 `GATEWAY=https://gateway.example` 与 `TOKEN=<TOKEN>` 后，确认 `curl -i https://relay.example/keys` 返回 `200 OK` 且内容与网关一致。

---

## 运维操作

### 零停机 OHTTP 密钥轮换（每 90 天）

签名公钥列表有效期为 **120 天**，建议至少每 **90 天**轮换一次（请设置日历提醒）。

1. **在本地离线/备份机器上生成新密钥与新签名列表：**

   ```sh
   ohttp-gateway rotate ~/ohttp-keys
   ```

   此时 `~/ohttp-keys/keys` 中为 `新私钥,旧私钥`，`~/ohttp-keys/published` 则发布由同一个 `root` 签名的新公钥配置。

2. **步骤 A — 先更新 `KEYS`**（确保所有实例在客户端看到新公钥前已能同时解密新旧密钥）：
   - **Cloudflare Workers**：`cd cmd/worker && npx wrangler secret put KEYS < ~/ohttp-keys/keys`
   - **systemd / Docker**：更新 `gateway.env` 中的 `KEYS` 并重启或重建容器

3. **等待数分钟**，确保所有实例/Isolate 均加载了最新的 `KEYS`。

4. **步骤 B — 再更新 `PUBLISHED`**（客户端开始使用新公钥加密）：
   - **Cloudflare Workers**：`cd cmd/worker && npx wrangler secret put PUBLISHED < ~/ohttp-keys/published`
   - **systemd / Docker**：更新 `gateway.env` 中的 `PUBLISHED` 并重启或重建容器

   验证携带令牌访问 `GET /keys` 返回 `200`。

5. **步骤 C — 7 天后退役旧密钥**（等待所有客户端缓存的旧公钥列表刷新完成）：

   ```sh
   ohttp-gateway retire ~/ohttp-keys
   ```

   随后将更新后的 `~/ohttp-keys/keys`（此时仅剩新私钥）再次写入 `KEYS` 并重启/重新部署。

> **注意：** 务必先更新 `KEYS`，再更新 `PUBLISHED`。若顺序颠倒，实例会因校验失败无法启动（`gateway: PUBLISHED names none of KEYS`），或在灰度期间返回 `ohttp-key` 解密错误。

### 零停机更换中继令牌

1. 在网关 `TOKENS` 中追加新令牌：`TOKENS=旧令牌,新令牌`，重启或重新部署网关。
2. 在 `ohttp-relay` 侧将 `TOKEN` 更新为新令牌，并确认 `https://relay.example/keys` 返回 `200`。
3. 从网关 `TOKENS` 中移除旧令牌：`TOKENS=新令牌`，重启或重新部署网关。

### 升级版本

- **二进制**：替换 `/usr/local/bin/ohttp-gateway` 后执行 `sudo systemctl restart ohttp-gateway`。
- **Docker**：拉取新版本标签后执行 `docker compose up -d`。
- **Cloudflare Workers**：推送新发布标签（配置了 CI/CD 时），或执行 `make deploy DOMAIN=... REFUSED=... VERSION=...`。

---

## 故障排查

| 现象 | 原因 | 解决方法 |
|---|---|---|
| 启动报错：`gateway: TOKENS is empty` | 未配置 `TOKENS` | 在 `gateway.env` 中配置 `TOKENS` 或执行 `wrangler secret put TOKENS`。 |
| 启动报错：`gateway: KEYS: number N: ...` | `KEYS` 内容损坏、包含多余引号或换行 | 直接从 `~/ohttp-keys/keys` 读取原值，不要额外加引号。 |
| 启动报错：`gateway: PUBLISHED is not base64` | `PUBLISHED` 被截断、折行或加了引号 | 从 `~/ohttp-keys/published` 复制完整的单行 Base64 字符串。 |
| 启动报错：`gateway: PUBLISHED names none of KEYS` | 先更新了 `PUBLISHED` 而未更新 `KEYS`，或两个文件不是同一次轮换的产物 | 先用 `~/ohttp-keys/keys` 更新 `KEYS`，再用 `~/ohttp-keys/published` 更新 `PUBLISHED`。 |
| 所有请求均返回 `404` | 未带或带错 `Authorization: Bearer <token>`，或反向代理剥离了 `Authorization` 头 | 核对网关 `TOKENS` 与中继 `TOKEN` 一致，并确认反向代理透传 `Authorization`。 |
| 客户端校验 `/keys` 签名失败或提示过期 | 客户端配置了错误的 `root` 公钥，或 `published` 已超过 120 天有效期 | 确认客户端填写的是 `rotate` 终端打印的 `root` **公钥**（而非 `~/ohttp-keys/root` 文件内容），并在 `until` 到期前轮换密钥。 |
| 抓取正常图片却返回加密 `403` | 目标是 IP 地址、非标准端口，或命中了 `REFUSED` / `local` / `internal` / `localhost` | 检查 `REFUSED` 配置（例如误填 `REFUSED=com` 会拦截所有 `.com` 域名）。 |
| 自托管服务器返回加密 `502` | 上游不可达、超过 5 次跳转，或 DNS 解析出了内网/保留 IP（被 `server.PublicWeb` 拒绝） | 检查网关主机的外网连通性与 DNS 解析结果（避免内部 Split-DNS 把公网域名解析成内网 IP）。 |
| 图片链接返回加密 `415` | 目标服务器返回了状态码 200 的 HTML 错误/登录页、空响应体，或无法识别的非图片格式 | 直接检查该链接实际返回的内容是否为合法图片（`image/*`）。 |
