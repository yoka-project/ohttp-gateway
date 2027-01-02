import type { IncomingMessage } from 'node:http'
import type { LookupFunction } from 'node:net'
import dns from 'node:dns'
import http from 'node:http'
import https from 'node:https'
import { Readable } from 'node:stream'
import { isPublicIP } from '../../src/address.ts'

export function createWeb(lookup: LookupFunction): (request: Request) => Promise<Response> {
  return async (request) => {
    const url = new URL(request.url)
    const message = await new Promise<IncomingMessage>((resolve, reject) => {
      const { get } = url.protocol === 'https:' ? https : http
      const headers = { ...Object.fromEntries(request.headers), 'accept-encoding': 'gzip' }
      get(url, { headers, lookup, signal: request.signal })
        .on('response', resolve)
        .on('error', reject)
    })
    try {
      const headers = new Headers()
      for (const [name, values] of Object.entries(message.headersDistinct))
        for (const value of values ?? []) headers.append(name, value)
      const body = Readable.toWeb(message) as ReadableStream<Uint8Array<ArrayBuffer>>
      return new Response(
        headers.get('content-encoding') === 'gzip'
          ? body.pipeThrough(new DecompressionStream('gzip'))
          : body,
        { status: message.statusCode, headers },
      )
    } catch (error) {
      message.destroy()
      throw error
    }
  }
}

export const publicLookup: LookupFunction = (hostname, options, callback) => {
  dns.lookup(hostname, options, (error, address, family) => {
    const found = Array.isArray(address) ? address.map((entry) => entry.address) : [address]
    if (!error && !found.every(isPublicIP)) {
      callback(new Error('gateway: not a public address'), address, family)
      return
    }
    callback(error, address, family)
  })
}
