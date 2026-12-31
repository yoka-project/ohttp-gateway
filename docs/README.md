# ohttp-gateway 文档

| 文档 | 内容 |
|---|---|
| [architecture.md](standards/architecture.md) | 接口、网址和图片的规则、平台要提供什么 |
| [security.md](standards/security.md) | 看到什么、密钥、滥用 |
| [testing.md](standards/testing.md) | 命令、守卫测试、未验证项 |
| [cloudflare.md](guides/cloudflare.md) | 部署到 Cloudflare Workers，更换密钥 |
| [server.md](guides/server.md) | 迁到其他云 |

决策记录在 `yoka-project/yoka` 的 `docs/decisions/0013-ohttp-services.md`。

## 编写约定

- 同一条规则只维护在一处，其他文档通过链接引用。
- 写规则、数值和约束；仅在省略原因容易导致误改时，用一句话说明。
- 不重复代码已表达的细节，不写具体版本号。
