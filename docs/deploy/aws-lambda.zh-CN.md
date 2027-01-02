# AWS Lambda 部署指南（ohttp-gateway）

[English](aws-lambda.md) | 简体中文

AWS Lambda 适配器位于 `ts/platforms/aws-lambda/`，基于 **Node.js 24（`arm64`）与 Function URL 流式响应（`InvokeMode: RESPONSE_STREAM`）**。使用 `node:http` 的 DNS lookup 钩子，在实际建连前拦截内网、回环、链路本地、云元数据与保留 IP（可防 DNS Rebinding），并在前 6 MB 不限速流式窗口内原生返回最大 5 MB 的加密图片。

## 方式一：使用 AWS SAM CLI 部署

1. 构建独立 Lambda 单文件产物：

   ```sh
   npm ci --prefix ts
   npm --prefix ts run build
   ```

2. 使用 `ts/platforms/aws-lambda/template.yaml` 部署：

   ```sh
   sam deploy \
     --template-file ts/platforms/aws-lambda/template.yaml \
     --stack-name ohttp-gateway \
     --capabilities CAPABILITY_IAM \
     --resolve-s3 \
     --parameter-overrides \
       Keys="$(cat ~/ohttp-keys/keys)" \
       Published="$(cat ~/ohttp-keys/published)" \
       Tokens="<共享令牌>" \
       Refused="relay.example,gateway.example"
   ```

3. 部署完成后输出 `GatewayUrl`（`https://<url-id>.lambda-url.<region>.on.aws/`）。

## 方式二：AWS 控制台上传 Zip

1. 执行 `npm ci --prefix ts && npm --prefix ts run build`，将 `ts/dist/aws-lambda/index.mjs` 打包为 zip。
2. 新建 Node.js 24.x（`arm64`）Lambda 函数，Handler 设为 `index.handler`，内存 `256 MB`，超时 `65s`。
3. 开启 **Function URL**，`AuthType` 选 `NONE`，**Invoke mode 务必选 `RESPONSE_STREAM`**。
4. 配置环境变量 `KEYS`、`PUBLISHED`、`TOKENS`、`REFUSED`。
5. 如需绑定自定义域名，可在 Function URL 前挂载 CloudFront（关闭缓存，并确保透传 `Authorization` 请求头）。
