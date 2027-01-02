# Render Deployment (ohttp-gateway)

English | [简体中文](render.zh-CN.md)

Render can run the prebuilt Go Docker image (`ghcr.io/yoka-project/ohttp-gateway:latest`). A Blueprint template is included at `deploy/render/render.yaml`.

> **Free tier caveat:** Render Free Web Services spin down after 15 minutes of inactivity and can take up to 50 seconds to wake up, which may exceed client timeouts on the first request. Use the Starter plan or choose Cloudflare / Vercel / AWS Lambda / Koyeb / Cloud Run for instant responses.

## Manual Deployment from Container Image

1. Open **Render Dashboard → New → Web Service → Existing Image**.
2. Image URL: `ghcr.io/yoka-project/ohttp-gateway:latest`.
3. Add environment variables:
   - `LISTEN` = `:8080`
   - `KEYS` = contents of `~/ohttp-keys/keys`
   - `PUBLISHED` = contents of `~/ohttp-keys/published`
   - `TOKENS` = `<shared-token>`
   - `REFUSED` = `relay.example,gateway.example`
4. Create the service and attach your custom domain under **Settings → Custom Domains**.
