import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'
import { describe, it, mock } from 'node:test'
import { checkHost, isPublicIP } from '../src/address.ts'
import { createGateway } from '../src/gateway.ts'
import {
  concat,
  encodeAscii,
  hkdfExpand,
  hkdfExtract,
  parseKeyText,
  setupRecipient,
  xorNonce,
} from '../src/hpke.ts'
import { openRequest, REQUEST_TYPE, RESPONSE_TYPE, SIGNED_KEYS_TYPE } from '../src/ohttp.ts'
import { sealedRequest, settings } from './vector.ts'

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

function fromHex(hex: string): Uint8Array<ArrayBuffer> {
  const clean = hex.replace(/\s+/g, '')
  const out = new Uint8Array(clean.length / 2)
  for (let i = 0; i < out.length; i++) out[i] = Number.parseInt(clean.slice(i * 2, i * 2 + 2), 16)
  return out
}

function toHex(bytes: Uint8Array): string {
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')
}

function encodeKeyText(id: number, secretHex: string): string {
  const raw = concat(new Uint8Array([id, 0x00, 0x20]), fromHex(secretHex))
  return Buffer.from(raw).toString('base64')
}

describe('RFC 9458 & draft-ietf-ohai-chunked-ohttp-08 vectors', () => {
  it('derives public key matching RFC 9458 and draft-08 test vectors', async () => {
    const vectors = [
      {
        name: 'RFC 9458',
        secret: '3c168975674b2fa8e465970b79c8dcf09f1c741626480bd4c6162fc5b6a98e1a',
        publicKey: '31e1f05a740102115220e9af918f738674aec95f54db6e04eb705aae8e798155',
      },
      {
        name: 'draft 08',
        secret: '1c190d72acdbe4dbc69e680503bb781a932c70a12c8f3754434c67d8640d8698',
        publicKey: '668eb21aace159803974a4c67f08b4152d29bed10735fd08f98ccdd6fe095708',
      },
    ]

    for (const v of vectors) {
      const parsed = await parseKeyText(encodeKeyText(1, v.secret))
      assert.equal(toHex(parsed.publicKey), v.publicKey, v.name)
    }
  })

  it('opens draft-08 chunked request vector and derives exact response nonce', async () => {
    const key = await parseKeyText(
      encodeKeyText(1, '1c190d72acdbe4dbc69e680503bb781a932c70a12c8f3754434c67d8640d8698'),
    )
    const sealed = fromHex(`
      01002000010001
      8811eb457e100811c40a0aa71340a1b81d804bb986f736f2f566a7199761a032
      1c2ad24942d4d692563012f2980c8fef437a336b9b2fc938ef77a5834f
      1d2e33d8fd25577afe31bd1c79d094f76b6250ae6549b473ecd950501311
      001c6c1395d0ef7c1022297966307b8a7f
    `)

    const req = new Request('https://gateway.example/', {
      method: 'POST',
      headers: { 'Content-Type': REQUEST_TYPE },
      body: sealed,
    })

    const { inner, reply } = await openRequest([key], req, 16 << 10, 32 << 10)
    assert.equal(inner.method, 'GET')
    assert.equal(inner.url, 'https://example.com/')
    assert.equal(inner.hasBody, false)

    const info = concat(
      encodeAscii('message/bhttp chunked request'),
      new Uint8Array([0]),
      sealed.subarray(0, 7),
    )
    const enc = sealed.subarray(7, 39)
    const recipient = await setupRecipient(key, enc, info)
    const responseNonce = fromHex('bcce7f4cb921309ba5d62edf1769ef09')
    const secret = await recipient.exportSecret(encodeAscii('message/bhttp chunked response'), 16)
    const prk = await hkdfExtract(concat(enc, responseNonce), secret)
    const baseNonce = await hkdfExpand(prk, encodeAscii('nonce'), 12)
    assert.equal(toHex(baseNonce), 'fead854635d2d5527d64f546')

    const aeadKeyBytes = await hkdfExpand(prk, encodeAscii('key'), 16)
    const aeadKey = await crypto.subtle.importKey('raw', aeadKeyBytes, { name: 'AES-GCM' }, false, [
      'decrypt',
    ])
    const c0 = fromHex('79bf1cc87fa0e2c02de4546945aa3d1e48')
    const c1 = fromHex('b348b5bd4c594c16b6170b07b475845d1f32')
    const c2 = fromHex('ed9d8a796617a5b27265f4d73247f639')
    const p0 = new Uint8Array(
      await crypto.subtle.decrypt({ name: 'AES-GCM', iv: xorNonce(baseNonce, 0) }, aeadKey, c0),
    )
    const p1 = new Uint8Array(
      await crypto.subtle.decrypt({ name: 'AES-GCM', iv: xorNonce(baseNonce, 1) }, aeadKey, c1),
    )
    const p2 = new Uint8Array(
      await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: xorNonce(baseNonce, 2), additionalData: encodeAscii('final') },
        aeadKey,
        c2,
      ),
    )
    assert.equal(toHex(concat(p0, p1, p2)), '0140c8')

    const res = await reply.send({
      status: 200,
      headers: [['Content-Type', 'image/png']],
      body: null,
    })
    assert.equal(res.status, 200)
    assert.equal(res.headers.get('content-type'), RESPONSE_TYPE)
    assert.equal(res.headers.get('incremental'), '?1')
    const body = new Uint8Array(await res.arrayBuffer())
    assert.ok(body.byteLength > 32 << 10)
  })
})

describe('ohttp-gateway pictures', () => {
  it('ends the answer when the picture has an empty chunk', async () => {
    const handler = await createGateway((name) => settings[name], {
      fetch: async () =>
        new Response(
          new ReadableStream({
            start(controller) {
              for (const size of [512, 0, 0, 8]) controller.enqueue(new Uint8Array(size))
              controller.close()
            },
          }),
          { headers: { 'Content-Type': 'image/svg+xml' } },
        ),
      allow: () => true,
    })
    const res = await handler(sealedRequest())
    assert.ok((await res.arrayBuffer()).byteLength > 32 << 10)
  })

  it('waits 20 s for a server to answer and 60 s for the whole picture', async () => {
    mock.timers.enable({ apis: ['setTimeout'] })
    const timeout = mock.method(AbortSignal, 'timeout', (ms: number) => {
      const late = new AbortController()
      setTimeout(() => late.abort(), ms)
      return late.signal
    })
    try {
      const signals: AbortSignal[] = []
      const asked = Promise.withResolvers<void>()
      const handler = await createGateway((name) => settings[name], {
        fetch(req) {
          signals.push(req.signal)
          if (signals.length === 1) return Promise.resolve(new Response(PNG))
          asked.resolve()
          return new Promise((_, reject) => req.signal.addEventListener('abort', reject))
        },
        allow: () => true,
      })
      await handler(sealedRequest())
      const silent = handler(sealedRequest())
      await asked.promise
      mock.timers.tick(20_000)
      assert.equal((await silent).headers.get('content-type'), RESPONSE_TYPE)
      assert.equal(signals[0].aborted, false)
      mock.timers.tick(40_000)
      assert.equal(signals[0].aborted, true)
    } finally {
      timeout.mock.restore()
      mock.timers.reset()
    }
  })
})

describe('ohttp-gateway validation and policy', () => {
  it('enforces public host and refused domain rules', () => {
    const allowed = [
      'http://a.example/',
      'http://a.example:80/',
      'https://a.example:443/',
      'http://A.Example./',
      'http://my_images.a.example/',
      'http://xn--bcher-kva.example/',
      'http://notyoka.example/',
    ]
    const blocked = [
      'http://a.example:8080/',
      'http://a.example:443/',
      'https://a.example:80/',
      'http://localhost/',
      'http://intranet/',
      'http://a.localhost/',
      'http://printer.local/',
      'http://metadata.google.internal/',
      'http://127.0.0.1/',
      'http://127.1/',
      'http://2130706433/',
      'http://0x7f.0.0.0x1/',
      'http://0x7f.1/',
      'http://1.2.3.4./',
      'http://[::1]/',
      'http://[::ffff:127.0.0.1]/',
      'http://yoka.example/',
      'http://images.YOKA.example./',
      'http://a..example/',
      'http://-a.example/',
      'http://user@a.example/',
    ]

    for (const u of allowed) assert.notEqual(checkHost(u, ['yoka.example']), null, u)
    for (const u of blocked) assert.equal(checkHost(u, ['yoka.example']), null, u)
  })

  it('rejects private, loopback, link-local, metadata, and reserved IPs', () => {
    assert.equal(isPublicIP('93.184.216.34'), true)
    assert.equal(isPublicIP('2606:2800:220:1:248:1893:25c8:1946'), true)
    for (const ip of [
      '127.0.0.1',
      '10.0.0.1',
      '172.16.0.1',
      '192.168.1.1',
      '169.254.169.254',
      '100.64.0.1',
      '0.0.0.0',
      '224.0.0.1',
      '::1',
      'fe80::1',
      'fc00::1',
      '::ffff:127.0.0.1',
      '2001:db8::1',
    ]) {
      assert.equal(isPublicIP(ip), false, ip)
    }
  })

  it('checks bearer token auth, /keys, broken requests, and settings', async () => {
    const keyText = encodeKeyText(
      1,
      '1c190d72acdbe4dbc69e680503bb781a932c70a12c8f3754434c67d8640d8698',
    )
    const key = await parseKeyText(keyText)
    const publishedBytes = concat(new Uint8Array(72), key.configBytes)
    const published = Buffer.from(publishedBytes).toString('base64')
    const env: Record<string, string> = {
      KEYS: keyText,
      PUBLISHED: published,
      TOKENS: 'old,new',
      REFUSED: 'yoka.example',
    }

    const handler = await createGateway((name) => env[name], {
      fetch: async () => new Response(PNG, { status: 200 }),
      allow: () => true,
    })

    for (const [auth, want] of [
      ['', 404],
      ['new', 404],
      ['Bearer ', 404],
      ['Bearer wrong', 404],
      ['Bearer old', 200],
      ['Bearer new', 200],
    ] as const) {
      const headers: Record<string, string> = {}
      if (auth) headers.Authorization = auth
      const res = await handler(new Request('https://gateway.example/keys', { headers }))
      assert.equal(res.status, want, auth)
      if (want === 200) assert.equal(res.headers.get('content-type'), SIGNED_KEYS_TYPE)
    }

    const unknownKey = await handler(
      new Request('https://gateway.example/', {
        method: 'POST',
        headers: { Authorization: 'Bearer new', 'Content-Type': REQUEST_TYPE },
        body: new Uint8Array(100),
      }),
    )
    assert.equal(unknownKey.status, 400)
    assert.equal(unknownKey.headers.get('content-type'), 'application/problem+json')

    const wrongType = await handler(
      new Request('https://gateway.example/', {
        method: 'POST',
        headers: { Authorization: 'Bearer new', 'Content-Type': 'text/plain' },
        body: 'hi',
      }),
    )
    assert.equal(wrongType.status, 415)

    await assert.rejects(() =>
      createGateway((name) => (name === 'TOKENS' ? '' : env[name]), {
        fetch: async () => new Response(),
        allow: () => true,
      }),
    )
    await assert.rejects(() =>
      createGateway((name) => (name === 'PUBLISHED' ? '?' : env[name]), {
        fetch: async () => new Response(),
        allow: () => true,
      }),
    )
  })
})
