# 部署 ohttp-gateway 到 Render

[English](render.md) | 简体中文

## 步骤

1. 进入 **Render 控制台 → New → Web Service → Existing Image**。
2. 镜像地址：`ghcr.io/yoka-project/ohttp-gateway:latest`。
3. 添加环境变量：
   - `LISTEN` = `:8080`
   - `KEYS` = `~/ohttp-keys/keys` 内容
   - `PUBLISHED` = `~/ohttp-keys/published` 内容
   - `TOKENS` = `<共享令牌>`
   - `REFUSED` = `relay.example,gateway.example`
4. 创建服务后在 **Settings → Custom Domains** 添加域名。
