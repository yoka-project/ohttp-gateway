# 部署 ohttp-gateway 到 Google Cloud Run

[English](cloud-run.md) | 简体中文

## 步骤

1. 保存密钥：

   ```sh
   gcloud secrets create ohttp-gateway-keys --data-file="$HOME/ohttp-keys/keys"
   gcloud secrets create ohttp-gateway-published --data-file="$HOME/ohttp-keys/published"
   gcloud secrets create ohttp-gateway-tokens --data-file="$HOME/ohttp-keys/token"
   ```

2. 部署：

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
