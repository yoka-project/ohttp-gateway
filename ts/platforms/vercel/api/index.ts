import process from 'node:process'
import { createGateway } from '../../../src/gateway.ts'
import { createLimit } from '../../../src/limit.ts'
import { createWeb, publicLookup } from '../../node/web.ts'

const allow = createLimit(600, 60_000)

let cached: Promise<(request: Request) => Promise<Response>> | undefined

async function handle(request: Request): Promise<Response> {
  cached ??= createGateway((name) => process.env[name], {
    fetch: createWeb(publicLookup),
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
