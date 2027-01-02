# Deploy ohttp-gateway to Cloudflare Workers

English | [简体中文](cloudflare.zh-CN.md)

You need:

- Node.js 24+
- A domain on Cloudflare
- [Keys and token](README.md#1-generate-keys) in `~/ohttp-keys`

Replace `gateway.example` and `relay.example` with your domains.

## 1. Sign in

```sh
npm ci --prefix ts
(cd ts && npx cf auth login)
```

## 2. Deploy

```sh
make deploy DOMAIN=gateway.example REFUSED=relay.example,gateway.example VERSION=first
```

## 3. Set the secrets

```sh
cd ts
npx cf workers secrets update KEYS --worker ohttp-gateway --type secret_text < ~/ohttp-keys/keys
npx cf workers secrets update PUBLISHED --worker ohttp-gateway --type secret_text < ~/ohttp-keys/published
npx cf workers secrets update TOKENS --worker ohttp-gateway --type secret_text < ~/ohttp-keys/token
cd ..
```

## 4. Check

```sh
make probe DOMAIN=gateway.example
```

If it fails, try again after a few minutes.

## 5. Deploy every release

1. Create a token under [Account API tokens](https://dash.cloudflare.com/?to=/:account/settings/api-tokens) from the **Edit Cloudflare Workers** template, limited to your domain.

2. Set the variables:

   ```sh
   gh variable set DOMAIN --body gateway.example
   gh variable set REFUSED --body relay.example,gateway.example
   gh api --silent -X PUT "repos/{owner}/{repo}/environments/production"
   ```

3. Paste the account ID, the part after `dash.cloudflare.com/` in the dashboard address:

   ```sh
   gh secret set CLOUDFLARE_ACCOUNT_ID --env production
   ```

4. Paste the token:

   ```sh
   gh secret set CLOUDFLARE_API_TOKEN --env production
   ```

Every `v*` tag now deploys.

## Roll back

```sh
gh workflow run deploy.yml -f tag=v0.2.0
```

## One-click deploy

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/yoka-project/ohttp-gateway/tree/main/ts)

1. Deploy with the button. It creates a copy of the repository, which does not follow releases.
2. Add these as secrets under **Settings → Variables and Secrets**:
   - `KEYS`: contents of `~/ohttp-keys/keys`
   - `PUBLISHED`: contents of `~/ohttp-keys/published`
   - `TOKENS`: contents of `~/ohttp-keys/token`
   - `REFUSED`: `relay.example,gateway.example`
3. Add `gateway.example` under **Settings → Domains & Routes**.
