# Cloudflare Workers Deployment (ohttp-gateway)

English | [简体中文](cloudflare.zh-CN.md)

The Cloudflare Workers adapter lives in `ts/platforms/cloudflare/`. It runs the pure TypeScript + Web Crypto gateway (~9 KB gzipped), works on both **Workers Free** and **Workers Paid**, enforces `global_fetch_strictly_public`, disables `workers_dev`, `preview_urls`, and `observability`, and binds Cloudflare's native `LIMIT` rate limiter (600 requests / 60 s per image host).

## Option A: One-Click Deploy

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/yoka-project/ohttp-gateway/tree/main/ts)

1. Generate keys on a trusted machine with `ohttp-gateway rotate ~/ohttp-keys`.
2. Deploy. The setup page asks for no settings, so the Worker answers with errors until the next step.
3. In **Workers & Pages → ohttp-gateway → Settings → Variables and Secrets**, add all four as secrets; later deployments keep them:
   - `KEYS`: contents of `~/ohttp-keys/keys`
   - `PUBLISHED`: contents of `~/ohttp-keys/published`
   - `TOKENS`: generated with `openssl rand -base64 32`
   - `REFUSED`: e.g. `relay.example,gateway.example`
4. Under **Settings → Domains & Routes**, attach your custom domain (e.g. `gateway.example`).
5. Verify unauthenticated access returns `404`: `curl -s -o /dev/null -w '%{http_code}\n' https://gateway.example/keys`.

The button copies `ts/` into a new repository of yours, which does not follow releases of this one. To deploy every release from this repository, use Options B and C instead.

## Option B: Manual CLI (`cf`)

Requirements: Node.js 24+, a domain hosted on Cloudflare. `ts/cloudflare.config.ts` configures the Worker; `make deploy` passes it the domain and `REFUSED`.

1. Install the packages and sign in:

   ```sh
   npm ci --prefix ts
   cd ts
   npx cf auth login
   cd ..
   ```

2. Deploy to your custom domain. This creates the Worker, which answers with errors until it has its secrets:

   ```sh
   make deploy DOMAIN=gateway.example REFUSED=relay.example,gateway.example VERSION=v0.1.0
   ```

3. Set the secrets:

   ```sh
   cd ts
   npx cf workers secrets update KEYS --worker ohttp-gateway --type secret_text < ~/ohttp-keys/keys
   npx cf workers secrets update PUBLISHED --worker ohttp-gateway --type secret_text < ~/ohttp-keys/published
   openssl rand -base64 32 | tee /dev/tty | npx cf workers secrets update TOKENS --worker ohttp-gateway --type secret_text
   cd ..
   ```

4. Verify unauthenticated `/keys` returns `404`:

   ```sh
   make probe DOMAIN=gateway.example
   ```

5. Privacy check after deploying `ohttp-relay`: open **Workers & Pages → ohttp-gateway → Logs → Live** in the dashboard, which stores nothing. Trigger a request through the relay and confirm `cf-connecting-ip` is **not** your client IP.

## Option C: GitHub Actions Auto-Deploy

The repository ships `.github/workflows/deploy.yml`:

1. Add **Repository Variables** (*Settings → Secrets and variables → Actions → Variables*):
   - `DOMAIN` (e.g. `gateway.example`)
   - `REFUSED` (e.g. `relay.example,gateway.example`)
2. Create an Environment named `production` with Secrets:
   - `CLOUDFLARE_ACCOUNT_ID`
   - `CLOUDFLARE_API_TOKEN` (from the **Edit Cloudflare Workers** template)
3. Create the Worker and its secrets (`KEYS`, `PUBLISHED`, `TOKENS`) once with [Option B](#option-b-manual-cli-cf) (GitHub Actions never uploads them).
4. Pushing a `v*` tag deploys and probes automatically.
