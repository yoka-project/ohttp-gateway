# Netlify Edge Functions 部署指南（ohttp-gateway）

[English](netlify.md) | 简体中文

Netlify 适配器位于 `ts/platforms/netlify/`，运行在 Netlify Edge Functions（Deno 运行时，单次请求 50 ms CPU，原生流式输出与 `Deno.resolveDns` 公网 IP 校验）。

## 通过 Git 导入部署

1. 在 Netlify 控制台点击 **Add new site → Import an existing project**，选择 `ohttp-gateway`。
2. 在 **Build settings** 中将 **Base directory** 设为 `ts/platforms/netlify`（Build command 留空）。
3. 配置环境变量：`KEYS`、`PUBLISHED`、`TOKENS`、`REFUSED`。
4. 部署完成后在 **Domain management** 绑定自定义域名。

## 通过 Netlify CLI 部署

```sh
cd ts/platforms/netlify
npx netlify link
npx netlify env:set KEYS "$(cat ~/ohttp-keys/keys)"
npx netlify env:set PUBLISHED "$(cat ~/ohttp-keys/published)"
npx netlify env:set TOKENS "<共享令牌>"
npx netlify env:set REFUSED "relay.example,gateway.example"
npx netlify deploy --prod
```
