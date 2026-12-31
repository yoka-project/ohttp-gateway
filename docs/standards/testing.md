# 测试

| 命令 | 内容 | 时机 |
|---|---|---|
| `make check` | 构建、`go vet`、单元测试、编译 Worker | 每次提交前 |
| `make race` | 竞态检测 | 修改 `gateway.go`、`picture.go` 后 |
| `make e2e` | 在 Workers 运行时里跑通客户端、中继、网关、图片服务器 | 修改本仓库、`ohttp-relay` 或 `ohttp/worker` 后；先在 `e2e` 运行 `npm ci` |

## 守卫测试

| 约束 | 测试 |
|---|---|
| 依赖方向 | `TestImports` |
| 每种结果的状态和大小 | `TestPicture`、`TestTooLargeOnTheWay` |
| 图片服务器只收到固定的头，跳转后也一样 | `TestWhatTheServerSees`、`TestWorkers` |
| 不能访问 IP、内部域名、其他端口、自己的域名 | `TestAllowed` |
| 只接受中继 | `TestOnlyTheRelay` |
| 解不开的请求 | `TestBrokenRequests` |
| 配置不对时不启动，错误里没有私钥 | `TestLoad` |
| 更换密钥后，网关和公钥列表对得上 | `TestRotate` |
| 40 个慢服务器不影响其他请求 | `TestWorkers` |

## 未验证

- 真实的 Cloudflare 部署；真实环境里网关和图片服务器实际收到的请求头。
- 常见群发平台是否拦截 Cloudflare 的出口。
