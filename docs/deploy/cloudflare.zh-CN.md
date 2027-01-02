# 部署 ohttp-gateway 到 Cloudflare Workers

[English](cloudflare.md) | 简体中文

需要：

- Node.js 24+
- 已托管在 Cloudflare 的域名
- `~/ohttp-keys` 中的[密钥和令牌](README.zh-CN.md#1-生成密钥)

将 `gateway.example` 和 `relay.example` 换成你的域名。

## 1. 登录

```sh
npm ci --prefix ts
(cd ts && npx cf auth login)
```

## 2. 部署

```sh
make deploy DOMAIN=gateway.example REFUSED=relay.example,gateway.example VERSION=first
```

## 3. 写入密钥

```sh
cd ts
npx cf workers secrets update KEYS --worker ohttp-gateway --type secret_text < ~/ohttp-keys/keys
npx cf workers secrets update PUBLISHED --worker ohttp-gateway --type secret_text < ~/ohttp-keys/published
npx cf workers secrets update TOKENS --worker ohttp-gateway --type secret_text < ~/ohttp-keys/token
cd ..
```

## 4. 检查

```sh
make probe DOMAIN=gateway.example
```

失败时，等几分钟再试。

## 5. 发版时自动部署

1. 在 [Account API tokens](https://dash.cloudflare.com/?to=/:account/settings/api-tokens) 用 **Edit Cloudflare Workers** 模板创建 Token，域名只选你的域名。

2. 设置变量：

   ```sh
   gh variable set DOMAIN --body gateway.example
   gh variable set REFUSED --body relay.example,gateway.example
   gh api --silent -X PUT "repos/{owner}/{repo}/environments/production"
   ```

3. 粘贴账号 ID（控制台网址 `dash.cloudflare.com/` 后面的部分）：

   ```sh
   gh secret set CLOUDFLARE_ACCOUNT_ID --env production
   ```

4. 粘贴 Token：

   ```sh
   gh secret set CLOUDFLARE_API_TOKEN --env production
   ```

之后每个 `v*` 标签都会自动部署。

## 回滚

```sh
gh workflow run deploy.yml -f tag=v0.2.0
```

## 一键部署

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/yoka-project/ohttp-gateway/tree/main/ts)

1. 点击按钮部署。它会新建一个仓库副本，不随发版更新。
2. 在 **Settings → Variables and Secrets** 添加以下 Secret：
   - `KEYS`：`~/ohttp-keys/keys` 的内容
   - `PUBLISHED`：`~/ohttp-keys/published` 的内容
   - `TOKENS`：`~/ohttp-keys/token` 的内容
   - `REFUSED`：`relay.example,gateway.example`
3. 在 **Settings → Domains & Routes** 添加 `gateway.example`。
