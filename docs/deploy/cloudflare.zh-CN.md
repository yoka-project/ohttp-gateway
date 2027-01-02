# Cloudflare Workers 部署指南（ohttp-gateway）

[English](cloudflare.md) | 简体中文

Cloudflare Workers 适配器位于 `ts/platforms/cloudflare/`，运行纯 TypeScript + 原生 Web Crypto 实现（gzip 约 9 KB），**完整支持 Workers Free 与 Workers Paid 套餐**。默认开启 `global_fetch_strictly_public`、关闭 `workers_dev`、`preview_urls` 与 `observability`，并绑定 Cloudflare 原生限流器 `LIMIT`（每个目标图片主机每 60 秒 600 次）。

## 方式一：一键部署

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/yoka-project/ohttp-gateway/tree/main/ts)

1. 在可信的机器上运行 `ohttp-gateway rotate ~/ohttp-keys` 生成密钥。
2. 填写部署页面。所有值都存为 Secret，之后重新部署也会保留：
   - `KEYS`：`~/ohttp-keys/keys` 的内容
   - `PUBLISHED`：`~/ohttp-keys/published` 的内容
   - `TOKENS`：用 `openssl rand -base64 32` 生成
   - `REFUSED`：如 `relay.example,gateway.example`
3. 进入 **Settings → Domains & Routes** 绑定自定义域名（如 `gateway.example`）。
4. 验证未鉴权访问返回 `404`：`curl -s -o /dev/null -w '%{http_code}\n' https://gateway.example/keys`。

按钮会把 `ts/` 复制成你名下的新仓库，它不会跟随本仓库发版。若要每次发版自动部署，请保持 Worker 名称为 `ohttp-gateway`，在 **Settings → Build** 断开副本仓库，再配置[方式三](#方式三github-actions-自动部署)。

## 方式二：手动命令行（`wrangler`）

环境要求：Node.js 24+，域名已托管在 Cloudflare。

1. 登录 `wrangler`：

   ```sh
   npx wrangler login
   ```

2. 写入 Secrets：

   ```sh
   cd ts
   npx wrangler secret put KEYS < ~/ohttp-keys/keys
   npx wrangler secret put PUBLISHED < ~/ohttp-keys/published
   openssl rand -base64 32 | tee /dev/tty | npx wrangler secret put TOKENS
   cd ..
   ```

3. 构建并部署到自定义域名：

   ```sh
   npm ci --prefix ts
   make deploy DOMAIN=gateway.example REFUSED=relay.example,gateway.example VERSION=v0.1.0
   ```

4. 验证未鉴权 `/keys` 返回 `404`：

   ```sh
   make probe DOMAIN=gateway.example
   ```

5. 部署好 `ohttp-relay` 后进行隐私自检：

   ```sh
   cd ts
   npx wrangler tail ohttp-gateway --format json | jq '.event.request.headers'
   ```

   通过中继发起请求，确认网关看到的 `cf-connecting-ip` **不是**你本机的公网 IP。

## 方式三：GitHub Actions 自动部署

仓库自带 `.github/workflows/deploy.yml`：

1. 配置 **仓库变量**（*Settings → Secrets and variables → Actions → Variables*）：
   - `DOMAIN`（如 `gateway.example`）
   - `REFUSED`（如 `relay.example,gateway.example`）
2. 新建名为 `production` 的 **Environment**，添加 Secrets：
   - `CLOUDFLARE_ACCOUNT_ID`
   - `CLOUDFLARE_API_TOKEN`（使用 **Edit Cloudflare Workers** 模板创建）
3. 使用 `wrangler secret put` 手动写入 `KEYS`、`PUBLISHED`、`TOKENS`（GitHub Actions 不会保存或上传这些密钥）。
4. 此后推送 `v*` 标签会自动部署与探测。
