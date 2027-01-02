# 部署 ohttp-gateway 到 Vercel

[English](vercel.md) | 简体中文

## 一键部署

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fyoka-project%2Fohttp-gateway&root-directory=ts%2Fplatforms%2Fvercel&env=KEYS,PUBLISHED,TOKENS,REFUSED&project-name=ohttp-gateway)

1. **Root Directory** 保持 `ts/platforms/vercel`。
2. 填写 `KEYS`、`PUBLISHED`、`TOKENS`、`REFUSED`，点击部署。
3. 在 **Project Settings → Domains** 添加域名。

## 命令行

```sh
cd ts/platforms/vercel
npx vercel env add KEYS
npx vercel env add PUBLISHED
npx vercel env add TOKENS
npx vercel env add REFUSED
npx vercel --prod
```
