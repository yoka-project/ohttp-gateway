# Cloudflare Workers Deployment (ohttp-gateway)

English | [简体中文](cloudflare.zh-CN.md)

The Cloudflare Workers adapter lives in `ts/platforms/cloudflare/`. It runs the pure TypeScript + Web Crypto gateway (~9 KB gzipped), works on both **Workers Free** and **Workers Paid**, enforces `global_fetch_strictly_public`, disables `workers_dev`, `preview_urls`, and `observability`, and binds Cloudflare's native `LIMIT` rate limiter (600 requests / 60 s per image host).

## Option A: One-Click Deploy

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/yoka-project/ohttp-gateway/tree/main/ts)

1. Generate keys on a trusted machine with `ohttp-gateway rotate ~/ohttp-keys`.
2. Fill in the setup page. Cloudflare stores every value as a secret, and later deployments keep them:
   - `KEYS`: contents of `~/ohttp-keys/keys`
   - `PUBLISHED`: contents of `~/ohttp-keys/published`
   - `TOKENS`: generated with `openssl rand -base64 32`
   - `REFUSED`: e.g. `relay.example,gateway.example`
3. Under **Settings → Domains & Routes**, attach your custom domain (e.g. `gateway.example`).
4. Verify unauthenticated access returns `404`: `curl -s -o /dev/null -w '%{http_code}\n' https://gateway.example/keys`.

The button copies `ts/` into a new repository of yours, which does not follow releases of this one. To deploy every release, keep the Worker name `ohttp-gateway`, disconnect the copy under **Settings → Build**, and set up [Option C](#option-c-github-actions-auto-deploy).

## Option B: Manual CLI (`wrangler`)

Requirements: Node.js 24+, a domain hosted on Cloudflare.

1. Authenticate Wrangler:

   ```sh
   npx wrangler login
   ```

2. Upload Secrets:

   ```sh
   cd ts
   npx wrangler secret put KEYS < ~/ohttp-keys/keys
   npx wrangler secret put PUBLISHED < ~/ohttp-keys/published
   openssl rand -base64 32 | tee /dev/tty | npx wrangler secret put TOKENS
   cd ..
   ```

3. Deploy to your custom domain:

   ```sh
   npm ci --prefix ts
   make deploy DOMAIN=gateway.example REFUSED=relay.example,gateway.example VERSION=v0.1.0
   ```

4. Verify unauthenticated `/keys` returns `404`:

   ```sh
   make probe DOMAIN=gateway.example
   ```

5. Privacy check after deploying `ohttp-relay`:

   ```sh
   cd ts
   npx wrangler tail ohttp-gateway --format json | jq '.event.request.headers'
   ```

   Trigger a request through the relay and confirm `cf-connecting-ip` is **not** your client IP.

## Option C: GitHub Actions Auto-Deploy

The repository ships `.github/workflows/deploy.yml`:

1. Add **Repository Variables** (*Settings → Secrets and variables → Actions → Variables*):
   - `DOMAIN` (e.g. `gateway.example`)
   - `REFUSED` (e.g. `relay.example,gateway.example`)
2. Create an Environment named `production` with Secrets:
   - `CLOUDFLARE_ACCOUNT_ID`
   - `CLOUDFLARE_API_TOKEN` (from the **Edit Cloudflare Workers** template)
3. Upload runtime secrets (`KEYS`, `PUBLISHED`, `TOKENS`) manually via `wrangler secret put`.
4. Pushing a `v*` tag deploys and probes automatically.
