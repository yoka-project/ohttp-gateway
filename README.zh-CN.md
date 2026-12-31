# ohttp-gateway

[Yoka Mail](https://github.com/yoka-project/yoka) 的 Oblivious HTTP 网关。它代取信里的图片，不知道是谁在读；[ohttp-relay](https://github.com/yoka-project/ohttp-relay) 知道是谁，不知道取什么。

[English](README.md) | 简体中文

- 只取图片：`GET`、公开的主机、最大 5 MB，每次跳转都重新检查。
- 图片服务器只看到网关和两个固定的请求头，看不到读信的人。
- 应答补齐长度，从大小看不出多少信息。不写日志，不缓存，不保存。
- 普通的 `http.Handler`：现在运行在 Cloudflare Workers，以后可以迁到任何服务器。

两部分由不同的人运行时，才没有人同时知道两件事。现在都由 Yoka 运行：发件人看不到你的地址，但 Yoka 有能力把两边对上。

## 开发

```sh
make check
(cd e2e && npm ci) && make e2e
```

[文档](docs/README.md) · [部署到 Cloudflare](docs/guides/cloudflare.md) · [迁到服务器](docs/guides/server.md) · [安全](docs/standards/security.md)
