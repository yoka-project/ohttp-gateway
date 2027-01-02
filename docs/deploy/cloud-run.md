# Google Cloud Run Deployment (ohttp-gateway)

English | [简体中文](cloud-run.zh-CN.md)

Google Cloud Run deploys the static Go container image (`ghcr.io/yoka-project/ohttp-gateway:latest`) with millisecond cold starts, native HTTP streaming, and `server.PublicWeb()` SSRF protection. The Always Free tier includes 2M requests/month in Tier 1 regions (`us-central1`, `us-east1`, `us-west1`, `europe-west1`) with request-based billing (1 GiB/month free egress).

## Deploy via `gcloud`

1. Store secrets in Secret Manager:

   ```sh
   gcloud secrets create ohttp-gateway-keys --data-file=~/ohttp-keys/keys
   gcloud secrets create ohttp-gateway-published --data-file=~/ohttp-keys/published
   printf '%s' '<shared-token>' | gcloud secrets create ohttp-gateway-tokens --data-file=-
   ```

2. Deploy to Cloud Run:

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
     --set-env-vars="LISTEN=:8080,REFUSED=relay.example,gateway.example" \
     --set-secrets="KEYS=ohttp-gateway-keys:latest,PUBLISHED=ohttp-gateway-published:latest,TOKENS=ohttp-gateway-tokens:latest"
   ```

   Note: if `REFUSED` contains commas, pass `--set-env-vars="^@^LISTEN=:8080@REFUSED=relay.example,gateway.example"` so `gcloud` uses `@` as the delimiter.
