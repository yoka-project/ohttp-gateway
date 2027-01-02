# Operations & Troubleshooting (ohttp-gateway)

English | [简体中文](operations.zh-CN.md)

## Verification

1. Unauthenticated access returns `404`:

   ```sh
   curl -s -o /dev/null -w '%{http_code}\n' https://gateway.example/keys
   # Expect: 404
   ```

2. Authenticated `/keys` returns `200`:

   ```sh
   curl -i -H "Authorization: Bearer <TOKEN>" https://gateway.example/keys
   ```

3. Wrong outer media type returns `415`:

   ```sh
   curl -s -o /dev/null -w '%{http_code}\n' \
     -X POST \
     -H "Authorization: Bearer <TOKEN>" \
     -H "Content-Type: text/plain" \
     https://gateway.example/
   # Expect: 415
   ```

## Zero-Downtime Key Rotation (Every 90 Days)

Signed key lists expire after **120 days**. Rotate at least every **90 days**:

1. On your trusted offline machine, generate the next key and signed list:

   ```sh
   ohttp-gateway rotate ~/ohttp-keys
   ```

2. **Step A — Update `KEYS` first** (so all running instances can decrypt both the new and old keys):
   - Cloudflare Workers: `cd ts && npx cf workers secrets update KEYS --worker ohttp-gateway --type secret_text < ~/ohttp-keys/keys`
   - Other platforms: update `KEYS` and restart/redeploy.
3. Wait a few minutes for rollout across all instances/isolates.
4. **Step B — Update `PUBLISHED`** (clients begin encrypting to the new key):
   - Cloudflare Workers: `cd ts && npx cf workers secrets update PUBLISHED --worker ohttp-gateway --type secret_text < ~/ohttp-keys/published`
   - Other platforms: update `PUBLISHED` and restart/redeploy.
5. **Step C — Retire the old key after 7 days**:

   ```sh
   ohttp-gateway retire ~/ohttp-keys
   ```

   Upload the updated `~/ohttp-keys/keys` to `KEYS` again.

> Always update `KEYS` before `PUBLISHED`. Updating `PUBLISHED` first fails startup validation (`gateway: PUBLISHED names none of KEYS`).

## Zero-Downtime Relay Token Rotation

1. Append the new token to `TOKENS` (`TOKENS=old,new`) and restart/redeploy the gateway.
2. Update `TOKEN` on `ohttp-relay` and verify `https://relay.example/keys` returns `200`.
3. Remove the old token from `TOKENS` (`TOKENS=new`).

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
