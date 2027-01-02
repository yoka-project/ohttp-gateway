# Working on ohttp-gateway

The gateway of Yoka Mail's Oblivious HTTP (`github.com/yoka-project/ohttp-gateway`): it opens sealed requests and fetches pictures, never knowing who asked. Runs on Cloudflare Workers, as a program, and in Docker.

`README.md` binds the code and changes with it in the same commit.

## Commands

- `make check` — Go build/vet/test and TypeScript typecheck/fmt/lint/test/build. Run before commit.
- `make race` — race detector.
- `make e2e` — Go client, TypeScript relay, TypeScript gateway and a picture server in the Workers runtime (needs `ohttp-relay` beside this repository and `npm ci` in `ts` of both and in `e2e`); after changes here or in `ohttp-relay`.
- `make dist` — programs for every system, in `dist`.
- `make image` — Docker image for this machine.
- `make release` — user-initiated only; the tag publishes programs and image, and deploys.
- `make deploy` — user-initiated only.

## Layers

```text
gateway             Go gateway.go the http.Handler; address.go what may be asked; picture.go how it is fetched
cmd/ohttp-gateway   the program and the image; keys.go makes and signs keys
ts/src              TypeScript Web Crypto OHTTP/HPKE/BHTTP core and gateway handler
ts/platforms        Cloudflare Workers, Vercel, AWS Lambda, Netlify adapters
deploy/             Render, Docker Compose, systemd manifests
e2e                 the whole chain in the Workers runtime
docs/deploy/        bilingual deployment guides
```

- `gateway` knows no platform. The platform gives it a transport and a rate limit.
- It never imports `yoka`; `ohttp-relay` only in tests.

## Conventions

- One package per capability. No `util`, `common`, `helpers`, or `types` packages.
- One concept per file, ordered: imports, exported types, entry, helpers in call order. Constants/vars above first user.
- Inline a helper of one line with one caller.
- Do not repeat package name in symbol.
- English, no comments. Put non-obvious invariants (races, server quirks) in `README.md` and tests.
- Closed sets are string types with constants. Variants are interfaces with an unexported method.
- Add an interface, hook, or option only when two callers differ. No bare boolean arguments that hide what a call does.
- `ctx` first parameter; `context.Background()` only at lifecycle roots.
- Validate at boundaries (requests, servers, settings). Trust internal types.
- Prefer the standard library to code of our own.
- Wrap actionable errors with `%w`. Never put addresses, keys, or contents in errors or logs.
- Shared goroutine state has one lock and one owner; hand out copies; no mutable package globals.
- Fix a cause where it arises. No delay, retry, or flag to hide a wrong order.
- Packages return errors. `panic` only for mistakes in the code.
- No backward-compat shims, aliases, fallbacks, dead code, or `TODO`. Delete what a change makes unused.

## Safety

- It fetches pictures and nothing else: `GET`, no body, default ports, public host names, every redirect checked again.
- The picture server gets two fixed headers. Nothing from the inner request passes on.
- Errors after the request is opened travel sealed. A picture that breaks off never gets its final chunk.
- Domains and accounts belong to the deployment, never to the code.
- No logs, no storage, no cache. Addresses of pictures appear in no error.
- Private keys live in the folder of `ohttp-gateway rotate` and in the secrets of the platform, never in the repository. The signing key never leaves that folder.
- On a server, `server.PublicWeb` refuses private, loopback, link-local and metadata addresses after the name is resolved. Workers do this themselves.
- Handlers start no goroutine, set no timer, and never sleep; time limits belong to the platform.

## Tests

- Standard `testing` and `node:test`; table tests, `t.Run` when setup differs.
- No live network or real keys. Use `httptest` and fixed examples.
- Test through `New` and whole exchanges. No test for a helper.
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
