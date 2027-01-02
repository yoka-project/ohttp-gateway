import type { Writable } from 'node:stream'
import { Buffer } from 'node:buffer'
import dns from 'node:dns'
import process from 'node:process'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { Agent } from 'undici'
import { isPublicIP } from '../../src/address.ts'
import { createGateway } from '../../src/gateway.ts'
import { createLimit } from '../../src/limit.ts'

interface FunctionUrlEvent {
  rawPath?: string
  rawQueryString?: string
  headers?: Record<string, string | undefined>
  body?: string
  isBase64Encoded?: boolean
  requestContext?: {
    domainName?: string
    http?: {
      method?: string
      path?: string
    }
  }
}

declare const awslambda: {
  streamifyResponse: (
    fn: (event: FunctionUrlEvent, responseStream: Writable) => Promise<void>,
  ) => unknown
  HttpResponseStream: {
    from: (
      stream: Writable,
      metadata: { statusCode: number; headers: Record<string, string> },
    ) => Writable
  }
}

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

export const handler = awslambda.streamifyResponse(async (event, responseStream) => {
  cached ??= createGateway((name) => process.env[name], {
    fetch: (req) => fetch(req, { dispatcher: publicAgent } as RequestInit),
    allow,
  })

  const gateway = await cached
  const response = await gateway(toWebRequest(event))
  const headers: Record<string, string> = {}
  response.headers.forEach((value, key) => {
    headers[key] = value
  })
  const out = awslambda.HttpResponseStream.from(responseStream, {
    statusCode: response.status,
    headers,
  })
  if (!response.body) {
    out.end()
    return
  }
  await pipeline(Readable.fromWeb(response.body as never), out)
})

function toWebRequest(event: FunctionUrlEvent): Request {
  const method = event.requestContext?.http?.method ?? 'GET'
  const host = event.requestContext?.domainName ?? 'lambda.invalid'
  const path = event.rawPath ?? event.requestContext?.http?.path ?? '/'
  const query = event.rawQueryString ? `?${event.rawQueryString}` : ''
  const headers = new Headers()
  for (const [k, v] of Object.entries(event.headers ?? {})) {
    if (v !== undefined) headers.set(k, v)
  }

  const init: RequestInit = { method, headers }
  if (event.body !== undefined && method !== 'GET' && method !== 'HEAD') {
    init.body = event.isBase64Encoded
      ? new Uint8Array(Buffer.from(event.body, 'base64'))
      : event.body
  }
  return new Request(`https://${host}${path}${query}`, init)
}
