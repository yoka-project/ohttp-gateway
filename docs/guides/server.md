# 迁到其他云

1. 新增 `cmd/server/main.go`：

   | 项目 | 做法 |
   |---|---|
   | 配置 | `gateway.Load(os.Getenv)`，变量名与 Workers 相同 |
   | `Web` | `http.Transport`，`20 s` 时限，不用系统代理；`Dialer.Control` 拒绝内网、回环、链路本地和元数据地址 |
   | `Allow` | 内存令牌桶，每个键每 `60 s` 600 次 |
   | 关闭 | `http.Server.Shutdown` |

2. 部署，写入 `KEYS`、`PUBLISHED`、`TOKENS`、`REFUSED`。
3. 关闭负载均衡和主机的访问日志。
4. 把中继的 `GATEWAY` 改成新地址。
5. 旧网关没有请求后停掉它。
