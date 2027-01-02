# Deploy ohttp-gateway to AWS Lambda

English | [简体中文](aws-lambda.zh-CN.md)

## SAM CLI

1. Build:

   ```sh
   npm ci --prefix ts
   npm --prefix ts run build
   ```

2. Deploy:

   ```sh
   sam deploy \
     --template-file ts/platforms/aws-lambda/template.yaml \
     --stack-name ohttp-gateway \
     --capabilities CAPABILITY_IAM \
     --resolve-s3 \
     --parameter-overrides \
       Keys="$(cat ~/ohttp-keys/keys)" \
       Published="$(cat ~/ohttp-keys/published)" \
       Tokens="$(cat ~/ohttp-keys/token)" \
       Refused="relay.example,gateway.example"
   ```

3. Copy `GatewayUrl` from the output.

## Console

1. Run `npm ci --prefix ts && npm --prefix ts run build` and zip `ts/dist/aws-lambda/index.mjs`.
2. Create a Node.js 24.x (`arm64`) Lambda function with handler `index.handler`, memory `256 MB`, timeout `65s`.
3. Enable **Function URL** with `AuthType: NONE` and **Invoke mode: `RESPONSE_STREAM`**.
4. Set environment variables `KEYS`, `PUBLISHED`, `TOKENS`, and `REFUSED`.
5. For your own domain, add CloudFront: caching off, origin request policy `AllViewerExceptHostHeader`, `Authorization` forwarded.
