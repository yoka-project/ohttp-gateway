# Working on ohttp-gateway

The gateway of Yoka Mail's Oblivious HTTP (`github.com/yoka-project/ohttp-gateway`): it opens sealed requests and fetches pictures, never knowing who asked. Runs on Cloudflare Workers today and on any server later.

Docs start at `docs/README.md`: `standards/` binds the code and changes with it in the same commit; `guides/` are steps. The decision behind this repository is `docs/decisions/0013-ohttp-services.md` in `yoka-project/yoka`.

## Commands

- `make check` — build, vet, tests, bundle for Workers. Run before commit.
- `make race` — race detector.
- `make e2e` — client, relay, gateway and a picture server in the Workers runtime (needs `npm ci` in `e2e`); after changes here, in `ohttp-relay`, or in `ohttp/worker`.
- `make rotate`, `make retire` — change the keys; user-initiated only.
- `make deploy` — user-initiated only.

## Layers

```text
gateway        http.Handler: gateway.go; address.go what may be asked; picture.go how it is fetched; settings.go
cmd/worker     Cloudflare Workers: main.go, index.mjs, wrangler.jsonc
cmd/rotate     makes and signs keys
e2e            the whole chain in the Workers runtime
```

- Imports are fixed in `imports_test.go`. Register new packages/imports there first.
- `gateway` knows no platform. The platform gives it `Web` and `Allow`.
- It never imports `yoka`; `ohttp-relay` only in tests.

## Conventions

- One package per capability. No `util`, `common`, `helpers`, or `types` packages.
- One concept per file, ordered: imports, exported types, entry, helpers in call order. Constants/vars above first user.
- Do not repeat package name in symbol.
- English, no comments. Put non-obvious invariants (races, server quirks) in `docs/standards/` and tests.
- Closed sets are string types with constants. Variants are interfaces with an unexported method.
- Add an interface, hook, or option only when two callers differ. No bare boolean arguments that hide what a call does.
- `ctx` first parameter; `context.Background()` only at lifecycle roots.
- Validate at boundaries (requests, servers, settings). Trust internal types.
- Wrap actionable errors with `%w`. Never put addresses, keys, or contents in errors or logs.
- Shared goroutine state has one lock and one owner; hand out copies; no mutable package globals.
- Fix a cause where it arises. No delay, retry, or flag to hide a wrong order.
- Packages return errors. `panic` only for mistakes in the code.
- No backward-compat shims, aliases, fallbacks, dead code, or `TODO`. Delete what a change makes unused.

## Safety

- It fetches pictures and nothing else: `GET`, no body, default ports, public host names, every redirect checked again.
- The picture server gets two fixed headers. Nothing from the inner request passes on.
- Errors after the request is opened travel sealed. A picture that breaks off never gets its final chunk.
- No logs, no storage, no cache. Addresses of pictures appear in no error.
- Private keys live in the folder of `cmd/rotate` and in the secrets of the platform, never in the repository. The signing key never leaves that folder.
- On a server, the dialer refuses private, loopback, link-local and metadata addresses after the name is resolved. Workers do this themselves.
- Handlers start no goroutine, set no timer, and never sleep; time limits belong to the platform.

## Tests

- Standard `testing` and `node:test`; table tests, `t.Run` when setup differs.
- No live network or real keys. Use `httptest` and fixed examples.
- One visible behavior per test. A bug fix comes with the test that failed.
- Use locks/channels for ordering tests, never sleeps.
- A flaky test has a cause. Find it; do not rerun it.

## Dependencies

- `yoka-project/ohttp`; `yoka-project/ohttp-relay` in tests; `miniflare` in `e2e`. New dependencies require approval. No cgo.

## Working

- Read a file in full before changing it; see how its neighbors solve the same thing.
- Ask before changing the protocol, public interfaces, or dependencies, and before removing a feature.
- Report a cause outside the task; do not work around it.
- Text added to `README.md` goes into `README.zh-CN.md` too.

## Git

- Commit, tag, push only when asked.
- Format: `feat: …`, `fix: …`, `refactor: …`, `chore: …`, short single line. A scope goes in parentheses, `feat(gateway): …`; without one, leave the parentheses out.
- Stage files by path. Leave changes that are not yours. Never run `git reset --hard`, `git checkout .`, `git clean`, `git stash`, `--no-verify`, or force push.
