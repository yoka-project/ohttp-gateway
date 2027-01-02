import { isPublicIP } from '../../../src/address.ts'
import { createGateway } from '../../../src/gateway.ts'
import { createLimit } from '../../../src/limit.ts'

declare const Netlify: {
  env: { get: (key: string) => string | undefined }
}

declare const Deno: {
  resolveDns: (query: string, recordType: 'A' | 'AAAA') => Promise<string[]>
}

const allow = createLimit(600, 60_000)

async function assertPublicHost(hostname: string): Promise<void> {
  const [v4, v6] = await Promise.allSettled([
    Deno.resolveDns(hostname, 'A'),
    Deno.resolveDns(hostname, 'AAAA'),
  ])
  const ips = [
    ...(v4.status === 'fulfilled' ? v4.value : []),
    ...(v6.status === 'fulfilled' ? v6.value : []),
  ]
  if (ips.length === 0 || !ips.every(isPublicIP)) throw new Error('gateway: not a public address')
}

let cached: Promise<(request: Request) => Promise<Response>> | undefined

export default async function handler(request: Request): Promise<Response> {
  cached ??= createGateway((name) => Netlify.env.get(name), {
    async fetch(req) {
      await assertPublicHost(new URL(req.url).hostname)
      return fetch(req)
    },
    allow,
  })
  const gateway = await cached
  return gateway(request)
}
