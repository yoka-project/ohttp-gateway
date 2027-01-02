# AWS Lambda Deployment (ohttp-gateway)

English | [简体中文](aws-lambda.zh-CN.md)

The AWS Lambda adapter lives in `ts/platforms/aws-lambda/` and uses **Node.js 24 (`arm64`) with Lambda Function URL Response Streaming (`InvokeMode: RESPONSE_STREAM`)**. It bundles `undici` with a custom DNS lookup hook that rejects private, loopback, link-local, metadata, and reserved IPs at connection time (preventing DNS rebinding), and streams up to 5 MB sealed image responses natively inside the 6 MB uncapped streaming burst.

## Option A: Deploy with AWS SAM CLI

1. Build the self-contained Lambda bundle:

   ```sh
   npm ci --prefix ts
   npm --prefix ts run build
   ```

2. Deploy using `ts/platforms/aws-lambda/template.yaml`:

   ```sh
   sam deploy \
     --template-file ts/platforms/aws-lambda/template.yaml \
     --stack-name ohttp-gateway \
     --capabilities CAPABILITY_IAM \
     --resolve-s3 \
     --parameter-overrides \
       Keys="$(cat ~/ohttp-keys/keys)" \
       Published="$(cat ~/ohttp-keys/published)" \
       Tokens="<shared-token>" \
       Refused="relay.example,gateway.example"
   ```

3. The stack outputs `GatewayUrl` (`https://<url-id>.lambda-url.<region>.on.aws/`).

## Option B: AWS Console Zip Upload

1. Run `npm ci --prefix ts && npm --prefix ts run build` and zip `ts/dist/aws-lambda/index.mjs`.
2. Create a Node.js 24.x (`arm64`) Lambda function with handler `index.handler`, memory `256 MB`, timeout `65s`.
3. Enable **Function URL** with `AuthType: NONE` and **Invoke mode: `RESPONSE_STREAM`**.
4. Set environment variables `KEYS`, `PUBLISHED`, `TOKENS`, and `REFUSED`.
5. Optional: front the Function URL with CloudFront (caching disabled, `AllViewerExceptHostHeader` + forward `Authorization`) to bind a custom domain.
