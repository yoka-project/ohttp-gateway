import { createGateway } from '../../src/gateway.ts'

const NOBODY = '192.0.2.1'

export interface Env {
  KEYS?: string
  PUBLISHED?: string
  TOKENS?: string
  REFUSED?: string
  LIMIT: {
    limit: (options: { key: string }) => Promise<{ success: boolean }>
  }
}

interface Cached {
  signature: string
  handler: Promise<(request: Request) => Promise<Response>>
}

let cached: Cached | undefined

function envSignature(env: Env): string {
  return `${env.KEYS ?? ''}\0${env.PUBLISHED ?? ''}\0${env.TOKENS ?? ''}\0${env.REFUSED ?? ''}`
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const signature = envSignature(env)
    if (!cached || cached.signature !== signature) {
      cached = {
        signature,
        handler: createGateway(
          (name) => {
            if (name === 'KEYS') return env.KEYS
            if (name === 'PUBLISHED') return env.PUBLISHED
            if (name === 'TOKENS') return env.TOKENS
            if (name === 'REFUSED') return env.REFUSED
            return undefined
          },
          {
            fetch(req) {
              req.headers.set('X-Real-IP', NOBODY)
              return fetch(req, { cache: 'no-store' })
            },
            allow: async (key) => (await env.LIMIT.limit({ key })).success,
          },
        ),
      }
    }
    const handler = await cached.handler
    return handler(request)
  },
}
