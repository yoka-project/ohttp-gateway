import type { RequestListener } from 'node:http'
import type { AddressInfo, LookupFunction } from 'node:net'
import type { TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:http'
import process from 'node:process'
import { Writable } from 'node:stream'
import { describe, it, mock } from 'node:test'
import { gzipSync } from 'node:zlib'
import cloudflare from '../platforms/cloudflare/index.ts'
import { createWeb, publicLookup } from '../platforms/node/web.ts'
import { sealedRequest, settings } from './vector.ts'

const here: LookupFunction = (_hostname, _options, callback) =>
  callback(null, [{ address: '127.0.0.1', family: 4 }])

async function serve(t: TestContext, listener: RequestListener): Promise<string> {
  const server = createServer(listener).listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  return `http://pictures.example:${(server.address() as AddressInfo).port}/`
}

describe('web of Node platforms', () => {
  it('sends the given headers only and opens gzip', async (t) => {
    let seen: string[] = []
    const url = await serve(t, (request, response) => {
      seen = Object.keys(request.headers).sort()
      response.writeHead(200, { 'Content-Encoding': 'gzip', Connection: 'close' })
      response.end(gzipSync('picture'))
    })
    const response = await createWeb(here)(new Request(url, { headers: { Accept: 'image/*' } }))
    assert.equal(await response.text(), 'picture')
    assert.deepEqual(seen, ['accept', 'accept-encoding', 'connection', 'host'])
  })

  it('breaks the body when the server breaks off', async (t) => {
    const url = await serve(t, (_request, response) => {
      response.writeHead(200, { 'Content-Length': '100' })
      response.write('part', () => response.destroy())
    })
    const response = await createWeb(here)(new Request(url))
    await assert.rejects(response.arrayBuffer())
  })

  it('rejects a status that no response can have', async (t) => {
    const url = await serve(t, (_request, response) => {
      response.writeHead(999).end()
    })
    await assert.rejects(createWeb(here)(new Request(url)), RangeError)
  })

  it('reaches no private address', async (t) => {
    const url = await serve(t, () => assert.fail('reached the server'))
    const at = url.replace('pictures.example', 'localhost')
    await assert.rejects(createWeb(publicLookup)(new Request(at)), /not a public address/)
  })
})

it('names nobody as the client on Cloudflare', async () => {
  let seen: Headers | undefined
  const web = mock.method(globalThis, 'fetch', async (request: Request) => {
    seen = request.headers
    return new Response('<svg/>', { headers: { 'Content-Type': 'image/svg+xml' } })
  })
  try {
    const env = { ...settings, LIMIT: { limit: async () => ({ success: true }) } }
    await (await cloudflare.fetch(sealedRequest(), env)).arrayBuffer()
    assert.deepEqual(Object.fromEntries(seen ?? []), {
      accept: 'image/*',
      'user-agent': 'Mozilla/5.0',
      'x-real-ip': '192.0.2.1',
    })
  } finally {
    web.mock.restore()
  }
})

it('sends the status of an empty answer on AWS Lambda', async () => {
  let prelude: { statusCode: number } | undefined
  Object.assign(process.env, settings)
  Object.assign(globalThis, {
    awslambda: {
      streamifyResponse: (run: unknown) => run,
      HttpResponseStream: {
        from(stream: Writable, metadata: { statusCode: number }) {
          const write = stream.write.bind(stream)
          stream.write = ((chunk: string) => {
            prelude = metadata
            return write(chunk)
          }) as typeof stream.write
          return stream
        },
      },
    },
  })
  const { handler } = (await import('../platforms/aws-lambda/index.ts')) as unknown as {
    handler: (event: object, stream: Writable) => Promise<void>
  }
  const event = { rawPath: '/keys', requestContext: { http: { method: 'GET' } } }
  await handler(event, new Writable({ write: (_chunk, _encoding, done) => done() }))
  assert.equal(prelude?.statusCode, 404)
})
