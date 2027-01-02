import process from 'node:process'
import { bindings, defineConfig } from 'cf/config'

const { DOMAIN, REFUSED } = process.env

export default defineConfig({
  worker: {
    name: 'ohttp-gateway',
    entrypoint: 'platforms/cloudflare/index.ts',
    compatibilityDate: '2026-10-01',
    compatibilityFlags: ['global_fetch_strictly_public'],
    domains: DOMAIN ? [DOMAIN] : undefined,
    workersDev: false,
    previewUrls: false,
    observability: { enabled: false },
    env: {
      REFUSED: REFUSED ? bindings.text(REFUSED) : undefined,
      LIMIT: bindings.rateLimit({ namespace: '1002', simple: { limit: 600, period: 60 } }),
    },
  },
})
