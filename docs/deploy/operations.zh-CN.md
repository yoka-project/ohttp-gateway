# 部署验证、运维与故障排查（ohttp-gateway）

[English](operations.md) | 简体中文

## 部署验证

1. 未鉴权访问返回 `404`：

   ```sh
   curl -s -o /dev/null -w '%{http_code}\n' https://gateway.example/keys
   # 预期: 404
   ```

2. 携带令牌访问 `/keys` 返回 `200`：

   ```sh
   curl -i -H "Authorization: Bearer <TOKEN>" https://gateway.example/keys
   ```

3. 非法外层类型返回 `415`：

   ```sh
   curl -s -o /dev/null -w '%{http_code}\n' \
     -X POST \
     -H "Authorization: Bearer <TOKEN>" \
     -H "Content-Type: text/plain" \
     https://gateway.example/
   # 预期: 415
   ```

## 零停机 OHTTP 密钥轮换（每 90 天）

签名公钥列表有效期为 **120 天**，建议至少每 **90 天**轮换一次：

1. 在本地离线机器生成新密钥与新签名列表：

   ```sh
   ohttp-gateway rotate ~/ohttp-keys
   ```

2. **步骤 A — 先更新 `KEYS`**（确保所有实例在客户端看到新公钥前能同时解密新旧两把密钥）：
   - Cloudflare Workers：`cd ts && npx cf workers secrets update KEYS --worker ohttp-gateway --type secret_text < ~/ohttp-keys/keys`
   - 其他平台：更新 `KEYS` 并重启或重新部署。
3. 等待数分钟，确认所有实例/Isolate 生效。
4. **步骤 B — 再更新 `PUBLISHED`**（客户端开始使用新公钥加密）：
   - Cloudflare Workers：`cd ts && npx cf workers secrets update PUBLISHED --worker ohttp-gateway --type secret_text < ~/ohttp-keys/published`
   - 其他平台：更新 `PUBLISHED` 并重启或重新部署。
5. **步骤 C — 7 天后退役旧密钥**：

   ```sh
   ohttp-gateway retire ~/ohttp-keys
   ```

   再次将更新后的 `~/ohttp-keys/keys` 写入 `KEYS`。

> 务必先更新 `KEYS`，再更新 `PUBLISHED`，否则会因校验失败无法启动（`gateway: PUBLISHED names none of KEYS`）。

## 零停机更换中继令牌

1. 在网关 `TOKENS` 中追加新令牌：`TOKENS=旧令牌,新令牌`，重启或重新部署。
2. 更新 `ohttp-relay` 的 `TOKEN`，确认 `https://relay.example/keys` 返回 `200`。
3. 从网关 `TOKENS` 中移除旧令牌：`TOKENS=新令牌`。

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
