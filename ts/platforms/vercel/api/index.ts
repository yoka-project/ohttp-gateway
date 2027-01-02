import dns from 'node:dns'
import process from 'node:process'
import { Agent } from 'undici'
import { isPublicIP } from '../../../src/address.ts'
import { createGateway } from '../../../src/gateway.ts'
import { createLimit } from '../../../src/limit.ts'

const allow = createLimit(600, 60_000)

const publicAgent = new Agent({
  connect: {
    lookup(hostname, options, callback) {
      dns.lookup(hostname, { ...options, all: true }, (err, addresses) => {
        if (err) {
          callback(err, [])
          return
        }
        const list = Array.isArray(addresses) ? addresses : [addresses]
        if (list.length === 0 || !list.every((entry) => isPublicIP(entry.address))) {
          callback(new Error('gateway: not a public address'), [])
          return
        }
        if (options.all) {
          callback(null, list)
          return
        }
        callback(null, list[0].address, list[0].family)
      })
    },
  },
})

let cached: Promise<(request: Request) => Promise<Response>> | undefined

async function handle(request: Request): Promise<Response> {
  cached ??= createGateway((name) => process.env[name], {
    fetch: (req) => fetch(req, { dispatcher: publicAgent } as RequestInit),
    allow,
  })
  const handler = await cached
  return handler(request)
}

export const GET = handle
export const POST = handle
export const PUT = handle
export const DELETE = handle
export const PATCH = handle
export const HEAD = handle
export const OPTIONS = handle
