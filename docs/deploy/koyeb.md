# Koyeb Deployment (ohttp-gateway)

English | [简体中文](koyeb.zh-CN.md)

Koyeb's Hobby (Free) plan includes 1 free web service (512 MB RAM, 0.1 vCPU, automatic HTTPS, custom domains) and deploys the prebuilt Go Docker image (`ghcr.io/yoka-project/ohttp-gateway:latest`) directly with `server.PublicWeb()` SSRF protection.

## One-Click Deploy

[![Deploy to Koyeb](https://www.koyeb.com/static/images/deploy/button.svg)](https://app.koyeb.com/deploy?type=docker&name=ohttp-gateway&image=ghcr.io%2Fyoka-project%2Fohttp-gateway%3Alatest&ports=8080%3Bhttp%3B%2F&env%5BLISTEN%5D=%3A8080&env%5BKEYS%5D=&env%5BPUBLISHED%5D=&env%5BTOKENS%5D=&env%5BREFUSED%5D=)

1. Select the **Free** instance type.
2. Fill in `KEYS`, `PUBLISHED`, `TOKENS` (as secrets), and `REFUSED` (e.g. `relay.example,gateway.example`).
3. Keep `LISTEN=:8080`.
4. Deploy and attach your custom domain under **Settings → Domains**.
