# Operate ohttp-gateway

English | [简体中文](operations.zh-CN.md)

## Verification

```sh
curl -s -o /dev/null -w '%{http_code}\n' https://gateway.example/keys
# 404
curl -s -o /dev/null -w '%{http_code}\n' -H "Authorization: Bearer $(cat ~/ohttp-keys/token)" https://gateway.example/keys
# 200
```

On Cloudflare, open **Logs → Live** of the Worker and send a request through the relay. `cf-connecting-ip` must not be your address.

## Rotate the keys every 90 days

Keep this order. The published list expires after 120 days.

1. Make a new key:

   ```sh
   ohttp-gateway rotate ~/ohttp-keys
   ```

2. Update `KEYS`. On Cloudflare, in `ts`:

   ```sh
   npx cf workers secrets update KEYS --worker ohttp-gateway --type secret_text < ~/ohttp-keys/keys
   ```

3. Wait 5 minutes, then update `PUBLISHED`:

   ```sh
   npx cf workers secrets update PUBLISHED --worker ohttp-gateway --type secret_text < ~/ohttp-keys/published
   ```

4. After 7 days, remove the old key and update `KEYS` again:

   ```sh
   ohttp-gateway retire ~/ohttp-keys
   npx cf workers secrets update KEYS --worker ohttp-gateway --type secret_text < ~/ohttp-keys/keys
   ```

On other platforms, change the same settings and restart.

## Change the token

1. Gateway: set `TOKENS` to `old,new`.
2. Relay: set `TOKEN` to `new`.
3. Check that `https://relay.example/keys` returns `200`.
4. Gateway: set `TOKENS` to `new`.

## Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `gateway: TOKENS is empty` | Missing `TOKENS` | Set `TOKENS` in platform secrets or `gateway.env`. |
| `gateway: KEYS: number N: ...` | Malformed key, quotes, or line breaks | Copy raw contents of `~/ohttp-keys/keys` without quotes. |
| `gateway: PUBLISHED is not base64` | Truncated or quoted `PUBLISHED` | Copy the single-line Base64 from `~/ohttp-keys/published`. |
| `gateway: PUBLISHED names none of KEYS` | `PUBLISHED` updated before `KEYS` or mismatched rotation | Update `KEYS` first, then `PUBLISHED`. |
| Every request returns `404` | Token mismatch or proxy stripped `Authorization` | Match gateway `TOKENS` with relay `TOKEN` and verify proxy passes `Authorization`. |
| Client rejects `/keys` signature or reports expired | Wrong `root` public key or 120-day expiry reached | Use the terminal-printed `root` public key (not `~/ohttp-keys/root` file) and rotate keys before `until`. |
| Valid image returns sealed `403` | IP literal, non-standard port, or matched `REFUSED` / `local` / `internal` / `localhost` | Check `REFUSED` (never put a TLD like `com`). |
| Valid image returns sealed `502` | Upstream failure, >5 redirects, or DNS resolved to private/reserved IP | Verify upstream reachability and public DNS resolution. |
| Returns sealed `415` | Upstream returned HTML, empty body, or non-image content | Verify the URL actually returns an `image/*` payload. |
