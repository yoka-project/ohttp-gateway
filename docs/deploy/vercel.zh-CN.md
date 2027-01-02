# Vercel 部署指南（ohttp-gateway）

[English](vercel.md) | 简体中文

Vercel 适配器位于 `ts/platforms/vercel/`，基于 **Node.js Web Standard `Request`/`Response` 流式运行时**（兼容 Fluid Compute），在 Hobby 免费套餐上支持最高 20 MB 流式应答，并通过 `node:http` 的 DNS lookup 钩子在实际建连前拦截内网、回环、链路本地、云元数据与保留 IP（可防 DNS Rebinding）。

## 方式一：一键部署

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fyoka-project%2Fohttp-gateway&root-directory=ts%2Fplatforms%2Fvercel&env=KEYS,PUBLISHED,TOKENS,REFUSED&project-name=ohttp-gateway)

按提示填写 `KEYS`、`PUBLISHED`、`TOKENS` 与 `REFUSED`，部署后在 **Project Settings → Domains** 绑定自定义域名。

## 方式二：Vercel CLI

```sh
cd ts/platforms/vercel
npx vercel env add KEYS
npx vercel env add PUBLISHED
npx vercel env add TOKENS
npx vercel env add REFUSED
npx vercel --prod
```

> 导入仓库时请保持 **Root Directory** 为 `ts/platforms/vercel`。
