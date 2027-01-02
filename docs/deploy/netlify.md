# Netlify Edge Functions Deployment (ohttp-gateway)

English | [简体中文](netlify.zh-CN.md)

The Netlify adapter lives in `ts/platforms/netlify/` and runs on Netlify Edge Functions (Deno runtime, 50 ms CPU per request, native streaming, and `Deno.resolveDns` public IP validation).

## Deploy from Git

1. In the Netlify dashboard, choose **Add new site → Import an existing project** and select `ohttp-gateway`.
2. Under **Build settings**, set **Base directory** to `ts/platforms/netlify` (leave build command empty).
3. Add environment variables: `KEYS`, `PUBLISHED`, `TOKENS`, `REFUSED`.
4. Deploy and attach your custom domain under **Domain management**.

## Deploy via Netlify CLI

```sh
cd ts/platforms/netlify
npx netlify link
npx netlify env:set KEYS "$(cat ~/ohttp-keys/keys)"
npx netlify env:set PUBLISHED "$(cat ~/ohttp-keys/published)"
npx netlify env:set TOKENS "<shared-token>"
npx netlify env:set REFUSED "relay.example,gateway.example"
npx netlify deploy --prod
```
