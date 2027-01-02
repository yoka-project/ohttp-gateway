import type { Writable } from 'node:stream'
import { Buffer } from 'node:buffer'
import process from 'node:process'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { createGateway } from '../../src/gateway.ts'
import { createLimit } from '../../src/limit.ts'
import { createWeb, publicLookup } from '../node/web.ts'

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

let cached: Promise<(request: Request) => Promise<Response>> | undefined

export const handler = awslambda.streamifyResponse(async (event, responseStream) => {
  cached ??= createGateway((name) => process.env[name], {
    fetch: createWeb(publicLookup),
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
  out.write('')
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
