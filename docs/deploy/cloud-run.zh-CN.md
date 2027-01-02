# Google Cloud Run 部署指南（ohttp-gateway）

[English](cloud-run.md) | 简体中文

Google Cloud Run 可直接部署静态 Go 镜像（`ghcr.io/yoka-project/ohttp-gateway:latest`），冷启动数百毫秒、原生流式返回并具备 `server.PublicWeb()` SSRF 防护。Tier 1 区域按请求计费可享每月 200 万次请求 Always Free 额度（注意免费出站流量为 1 GiB/月）。

## 使用 `gcloud` 部署

1. 将密钥存入 Secret Manager：

   ```sh
   gcloud secrets create ohttp-gateway-keys --data-file=~/ohttp-keys/keys
   gcloud secrets create ohttp-gateway-published --data-file=~/ohttp-keys/published
   printf '%s' '<共享令牌>' | gcloud secrets create ohttp-gateway-tokens --data-file=-
   ```

2. 部署服务（因为 `REFUSED` 包含逗号，使用 `^@^` 指定自定义分隔符）：

   ```sh
   gcloud run deploy ohttp-gateway \
     --image=ghcr.io/yoka-project/ohttp-gateway:latest \
     --region=us-central1 \
     --platform=managed \
     --allow-unauthenticated \
     --port=8080 \
     --cpu=1 \
     --memory=256Mi \
     --min-instances=0 \
     --max-instances=5 \
     --set-env-vars="^@^LISTEN=:8080@REFUSED=relay.example,gateway.example" \
     --set-secrets="KEYS=ohttp-gateway-keys:latest,PUBLISHED=ohttp-gateway-published:latest,TOKENS=ohttp-gateway-tokens:latest"
   ```
