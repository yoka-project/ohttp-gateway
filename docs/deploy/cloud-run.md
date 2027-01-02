# Deploy ohttp-gateway to Google Cloud Run

English | [简体中文](cloud-run.zh-CN.md)

## Steps

1. Store the secrets:

   ```sh
   gcloud secrets create ohttp-gateway-keys --data-file="$HOME/ohttp-keys/keys"
   gcloud secrets create ohttp-gateway-published --data-file="$HOME/ohttp-keys/published"
   gcloud secrets create ohttp-gateway-tokens --data-file="$HOME/ohttp-keys/token"
   ```

2. Deploy:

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
