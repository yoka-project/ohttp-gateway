# Deploy ohttp-gateway to Koyeb

English | [简体中文](koyeb.zh-CN.md)

## One-click deploy

[![Deploy to Koyeb](https://www.koyeb.com/static/images/deploy/button.svg)](https://app.koyeb.com/deploy?type=docker&name=ohttp-gateway&image=ghcr.io%2Fyoka-project%2Fohttp-gateway%3Alatest&ports=8080%3Bhttp%3B%2F&env%5BLISTEN%5D=%3A8080&env%5BKEYS%5D=&env%5BPUBLISHED%5D=&env%5BTOKENS%5D=&env%5BREFUSED%5D=)

1. Select the **Free** instance type.
2. Fill in `KEYS`, `PUBLISHED`, `TOKENS` (as secrets), and `REFUSED` (e.g. `relay.example,gateway.example`).
3. Keep `LISTEN=:8080`.
4. Deploy, then add your domain under **Settings → Domains**.
