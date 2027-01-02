# Deploy ohttp-gateway to Render

English | [简体中文](render.zh-CN.md)

## Steps

1. Open **Render Dashboard → New → Web Service → Existing Image**.
2. Image URL: `ghcr.io/yoka-project/ohttp-gateway:latest`.
3. Add environment variables:
   - `LISTEN` = `:8080`
   - `KEYS` = contents of `~/ohttp-keys/keys`
   - `PUBLISHED` = contents of `~/ohttp-keys/published`
   - `TOKENS` = `<shared-token>`
   - `REFUSED` = `relay.example,gateway.example`
4. Create the service, then add your domain under **Settings → Custom Domains**.
