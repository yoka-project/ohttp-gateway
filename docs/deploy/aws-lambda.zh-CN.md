# 部署 ohttp-gateway 到 AWS Lambda

[English](aws-lambda.md) | 简体中文

## SAM CLI

1. 构建：

   ```sh
   npm ci --prefix ts
   npm --prefix ts run build
   ```

2. 部署：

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

3. 复制输出中的 `GatewayUrl`。

## 控制台

1. 执行 `npm ci --prefix ts && npm --prefix ts run build`，将 `ts/dist/aws-lambda/index.mjs` 打包为 zip。
2. 新建 Node.js 24.x（`arm64`）Lambda 函数，Handler 设为 `index.handler`，内存 `256 MB`，超时 `65s`。
3. 开启 **Function URL**，`AuthType` 选 `NONE`，**Invoke mode** 选 `RESPONSE_STREAM`。
4. 配置环境变量 `KEYS`、`PUBLISHED`、`TOKENS`、`REFUSED`。
5. 使用自己的域名时，在前面加 CloudFront：关闭缓存，源请求策略选 `AllViewerExceptHostHeader`，转发 `Authorization`。
