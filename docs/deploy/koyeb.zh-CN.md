# Koyeb 部署指南（ohttp-gateway）

[English](koyeb.md) | 简体中文

Koyeb 免费套餐（Hobby）提供 1 个免费 Web 服务（512 MB 内存、0.1 vCPU、自动 HTTPS、自定义域名），可直接拉取预构建的 Go 镜像（`ghcr.io/yoka-project/ohttp-gateway:latest`），内置 `server.PublicWeb()` SSRF 防护。

## 一键部署

[![Deploy to Koyeb](https://www.koyeb.com/static/images/deploy/button.svg)](https://app.koyeb.com/deploy?type=docker&name=ohttp-gateway&image=ghcr.io%2Fyoka-project%2Fohttp-gateway%3Alatest&ports=8080%3Bhttp%3B%2F&env%5BLISTEN%5D=%3A8080&env%5BKEYS%5D=&env%5BPUBLISHED%5D=&env%5BTOKENS%5D=&env%5BREFUSED%5D=)

1. 实例规格选择 **Free**。
2. 填写 `KEYS`、`PUBLISHED`、`TOKENS`（建议使用 Secret 类型）及 `REFUSED`（如 `relay.example,gateway.example`）。
3. 保持 `LISTEN=:8080`。
4. 部署完成后在 **Settings → Domains** 绑定自定义域名。
