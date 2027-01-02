# 运维 ohttp-gateway

[English](operations.md) | 简体中文

## 部署验证

```sh
curl -s -o /dev/null -w '%{http_code}\n' https://gateway.example/keys
# 404
curl -s -o /dev/null -w '%{http_code}\n' -H "Authorization: Bearer $(cat ~/ohttp-keys/token)" https://gateway.example/keys
# 200
```

在 Cloudflare 打开 Worker 的 **Logs → Live**，通过中继发一次请求。`cf-connecting-ip` 不能是你的 IP。

## 每 90 天轮换密钥

按顺序操作。公钥列表 120 天后过期。

1. 生成新密钥：

   ```sh
   ohttp-gateway rotate ~/ohttp-keys
   ```

2. 更新 `KEYS`。Cloudflare 在 `ts` 目录运行：

   ```sh
   npx cf workers secrets update KEYS --worker ohttp-gateway --type secret_text < ~/ohttp-keys/keys
   ```

3. 等 5 分钟，再更新 `PUBLISHED`：

   ```sh
   npx cf workers secrets update PUBLISHED --worker ohttp-gateway --type secret_text < ~/ohttp-keys/published
   ```

4. 7 天后移除旧密钥，再次更新 `KEYS`：

   ```sh
   ohttp-gateway retire ~/ohttp-keys
   npx cf workers secrets update KEYS --worker ohttp-gateway --type secret_text < ~/ohttp-keys/keys
   ```

其他平台修改相同的配置项并重启。

## 更换令牌

1. 网关：将 `TOKENS` 设为 `旧令牌,新令牌`。
2. 中继：将 `TOKEN` 设为 `新令牌`。
3. 确认 `https://relay.example/keys` 返回 `200`。
4. 网关：将 `TOKENS` 设为 `新令牌`。

## 故障排查

| 现象 | 原因 | 解决方法 |
|---|---|---|
| `gateway: TOKENS is empty` | 未配置 `TOKENS` | 在平台 Secret 或 `gateway.env` 中配置 `TOKENS`。 |
| `gateway: KEYS: number N: ...` | 私钥内容损坏、含多余引号或换行 | 直接使用 `~/ohttp-keys/keys` 原值，勿加引号。 |
| `gateway: PUBLISHED is not base64` | `PUBLISHED` 被截断、折行或加引号 | 从 `~/ohttp-keys/published` 复制单行完整 Base64。 |
| `gateway: PUBLISHED names none of KEYS` | 颠倒了 `KEYS` 与 `PUBLISHED` 更新顺序 | 先更新 `KEYS`，再更新 `PUBLISHED`。 |
| 所有请求返回 `404` | 令牌不匹配或代理剥离了 `Authorization` 头 | 核对两端令牌，确认代理透传 `Authorization`。 |
| 客户端校验 `/keys` 签名失败或提示过期 | 填错 `root` 公钥或超过 120 天有效期 | 客户端应填 `rotate` 终端打印的 `root` 公钥（非 `~/ohttp-keys/root` 文件），到期前轮换密钥。 |
| 正常图片返回加密 `403` | 目标是 IP、非标准端口或命中 `REFUSED` / `local` / `internal` / `localhost` | 检查 `REFUSED`（不要填入顶级域名如 `com`）。 |
| 返回加密 `502` | 上游不可达、超过 5 跳重定向或 DNS 解析到内网/保留 IP | 检查目标连通性与公网 DNS 解析。 |
| 返回加密 `415` | 目标返回 HTML、空响应或非图片类型 | 检查链接实际返回内容是否为合法图片。 |
