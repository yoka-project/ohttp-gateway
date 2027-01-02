# Vercel Deployment (ohttp-gateway)

English | [简体中文](vercel.zh-CN.md)

The Vercel adapter lives in `ts/platforms/vercel/` and runs on Vercel's **Node.js Web Standard `Request`/`Response` streaming runtime** (Fluid Compute compatible). It supports streamed OHTTP image responses up to 20 MB on the Hobby (Free) plan and uses a custom `undici` DNS lookup hook to reject private, loopback, link-local, metadata, and reserved IPs at connection time (preventing DNS rebinding).

## Option A: One-Click Deploy

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fyoka-project%2Fohttp-gateway&root-directory=ts%2Fplatforms%2Fvercel&env=KEYS,PUBLISHED,TOKENS,REFUSED&project-name=ohttp-gateway)

Fill in `KEYS`, `PUBLISHED`, `TOKENS`, and `REFUSED` when prompted, then attach your custom domain under **Project Settings → Domains**.

## Option B: Vercel CLI

```sh
cd ts/platforms/vercel
npx vercel env add KEYS
npx vercel env add PUBLISHED
npx vercel env add TOKENS
npx vercel env add REFUSED
npx vercel --prod
```

> Keep the project's **Root Directory** set to `ts/platforms/vercel`.
