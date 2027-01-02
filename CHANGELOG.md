# Changelog

## Unreleased

## 0.3.0 (2027-01-02)

- `ohttp-gateway rotate` signs key lists that do not expire; they expired after 120 days.

### 简体中文

- `ohttp-gateway rotate` 签名的公钥列表不再过期；此前 120 天后过期。

## 0.2.0 (2027-01-02)

- Refuses the domains in `REFUSED` in any case; names with capital letters were not refused before.
- Runs on Vercel and AWS Lambda, and in TypeScript on Cloudflare Workers, Free plan included.
- Deploys to Cloudflare with `cf` in place of `wrangler`.
- Publishes the programs for Linux, macOS and Windows without an archive too.
- Deployment guides for every platform, in English and Chinese.

### 简体中文

- `REFUSED` 中的域名不再区分大小写；此前含大写字母的域名不会被拒绝。
- 可以运行在 Vercel 和 AWS Lambda 上；Cloudflare Workers 改用 TypeScript 实现，支持免费套餐。
- 用 `cf` 代替 `wrangler` 部署到 Cloudflare。
- Linux、macOS、Windows 程序也可以不经压缩包直接下载。
- 提供各平台的中英文部署指南。

## 0.1.0 (2027-01-01)

- Opens chunked Oblivious HTTP requests and fetches pictures up to 5 MB.
- Checks every address and redirect; limits requests per host.
- `ohttp-gateway rotate` makes and signs keys.
- Runs on Cloudflare Workers, as a program on Linux, macOS and Windows, and in Docker.

### 简体中文

- 解开分块的 Oblivious HTTP 请求，取最大 5 MB 的图片。
- 检查每个网址和每次跳转，按主机限流。
- `ohttp-gateway rotate` 生成并签名密钥。
- 可以运行在 Cloudflare Workers 上，作为 Linux、macOS、Windows 程序运行，或用 Docker 运行。
