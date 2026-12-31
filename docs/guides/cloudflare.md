# 部署到 Cloudflare Workers

前提：Workers Paid 套餐；一个**不同于中继**的注册域名，在 Cloudflare 上。

1. 在 `cmd/worker/wrangler.jsonc` 加入网关的域名：

   ```jsonc
   "routes": [{ "pattern": "<网关域名>", "custom_domain": true }],
   ```

2. 选一个仓库以外的目录存放密钥，生成第一把：

   ```sh
   make rotate KEYS=~/ohttp-keys
   ```

   输出里的 `root` 是签名公钥，写进应用。备份这个目录。

3. 在 `cmd/worker` 写入配置：

   ```sh
   npx wrangler secret put KEYS < ~/ohttp-keys/keys
   npx wrangler secret put PUBLISHED < ~/ohttp-keys/published
   npx wrangler secret put TOKENS
   npx wrangler secret put REFUSED
   ```

   `REFUSED` 填 `yokamail.com,<网关域名>`。

4. 在仓库根目录运行 `make deploy`。
5. 确认 `https://<网关域名>/keys` 不带令牌时返回 `404`。

## 更换密钥

每 `90 天` 一次；超过 `120 天` 图片停止显示。

1. `make rotate KEYS=~/ohttp-keys`
2. 写入 `KEYS`，等几分钟，再写入 `PUBLISHED`。
3. `7 天` 后运行 `make retire KEYS=~/ohttp-keys`，再写入 `KEYS`。

## 约定

- 日志保持关闭。
- 不设支出上限：它会停掉账号里的所有 Worker。只设用量提醒。
