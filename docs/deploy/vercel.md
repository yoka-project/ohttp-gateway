# Deploy ohttp-gateway to Vercel

English | [简体中文](vercel.zh-CN.md)

## One-click deploy

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fyoka-project%2Fohttp-gateway&root-directory=ts%2Fplatforms%2Fvercel&env=KEYS,PUBLISHED,TOKENS,REFUSED&project-name=ohttp-gateway)

1. Keep **Root Directory** at `ts/platforms/vercel`.
2. Fill in `KEYS`, `PUBLISHED`, `TOKENS` and `REFUSED`, then deploy.
3. Add your domain under **Project Settings → Domains**.

## CLI

```sh
cd ts/platforms/vercel
npx vercel env add KEYS
npx vercel env add PUBLISHED
npx vercel env add TOKENS
npx vercel env add REFUSED
npx vercel --prod
```
