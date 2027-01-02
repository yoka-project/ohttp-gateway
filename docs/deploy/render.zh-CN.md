# Render 部署指南（ohttp-gateway）

[English](render.md) | 简体中文

Render 可直接拉取预构建 Go 容器镜像（`ghcr.io/yoka-project/ohttp-gateway:latest`），仓库也在 `deploy/render/render.yaml` 提供了 Blueprint 模板。

> **免费版提示：** Render 免费服务在 15 分钟无流量后会自动休眠，唤醒耗时可达 50 秒，容易导致首次请求超时。推荐优先选择 Cloudflare / Vercel / AWS Lambda / Koyeb / Cloud Run，或使用 Render Starter 方案。

## 使用现有镜像部署

1. 进入 **Render 控制台 → New → Web Service → Existing Image**。
2. 镜像地址：`ghcr.io/yoka-project/ohttp-gateway:latest`。
3. 添加环境变量：
   - `LISTEN` = `:8080`
   - `KEYS` = `~/ohttp-keys/keys` 内容
   - `PUBLISHED` = `~/ohttp-keys/published` 内容
   - `TOKENS` = `<共享令牌>`
   - `REFUSED` = `relay.example,gateway.example`
4. 创建服务后在 **Settings → Custom Domains** 绑定自定义域名。
