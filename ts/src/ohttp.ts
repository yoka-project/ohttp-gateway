import type { InnerRequest, InnerResponse } from './bhttp.ts'
import type { GatewayKey, RecipientContext } from './hpke.ts'
import { decodeRequest, encodeResponseStream } from './bhttp.ts'
import {
  asArrayBuffer,
  concat,
  encodeAscii,
  hkdfExpand,
  hkdfExtract,
  setupRecipient,
  xorNonce,
} from './hpke.ts'
import { decodeVarint, encodeVarint } from './varint.ts'

export const REQUEST_TYPE = 'message/ohttp-chunked-req'
export const RESPONSE_TYPE = 'message/ohttp-chunked-res'
export const SIGNED_KEYS_TYPE = 'application/vnd.yoka.signed-ohttp-keys'
const KEY_PROBLEM_TYPE = 'https://iana.org/assignments/http-problem-types#ohttp-key'

const REQUEST_LABEL = encodeAscii('message/bhttp chunked request')
const RESPONSE_LABEL = encodeAscii('message/bhttp chunked response')
const FINAL_AAD = encodeAscii('final')
const KEY_INFO = encodeAscii('key')
const NONCE_INFO = encodeAscii('nonce')
const EMPTY = new Uint8Array(0)

const HEAD_SIZE = 7
const ENC_SIZE = 32
const NONCE_SIZE = 16
const CHUNK_SIZE = 16 << 10
const AEAD_OVERHEAD = 16

export type OpenErrorKind = 'type' | 'key' | 'message'

export class OhttpError extends Error {
  readonly kind: OpenErrorKind
  constructor(kind: OpenErrorKind) {
    super(`ohttp: ${kind}`)
    this.kind = kind
  }
}

export interface ReplyContext {
  send: (response: InnerResponse) => Promise<Response>
}

export async function openRequest(
  keys: readonly GatewayKey[],
  request: Request,
  maxBytes: number,
  pad: number,
): Promise<{ inner: InnerRequest; reply: ReplyContext }> {
  if (request.headers.get('content-type') !== REQUEST_TYPE) throw new OhttpError('type')

  const sealed = await readLimited(request.body, maxBytes)
  if (!sealed || sealed.length < HEAD_SIZE) throw new OhttpError('message')

  const head = sealed.subarray(0, HEAD_SIZE)
  const key = keys.find((k) => bytesEqual(k.head, head))
  if (!key) throw new OhttpError('key')

  if (sealed.length < HEAD_SIZE + ENC_SIZE) throw new OhttpError('message')
  const enc = sealed.subarray(HEAD_SIZE, HEAD_SIZE + ENC_SIZE)
  const info = concat(REQUEST_LABEL, new Uint8Array([0]), head)

  let recipient: RecipientContext
  try {
    recipient = await setupRecipient(key, enc, info)
  } catch {
    throw new OhttpError('message')
  }

  const plain = await openFramedChunks(sealed.subarray(HEAD_SIZE + ENC_SIZE), recipient)

  let inner: InnerRequest
  try {
    inner = decodeRequest(plain)
  } catch {
    throw new OhttpError('message')
  }

  const reply: ReplyContext = {
    async send(response: InnerResponse): Promise<Response> {
      const responseNonce = crypto.getRandomValues(new Uint8Array(NONCE_SIZE))
      const secret = await recipient.exportSecret(RESPONSE_LABEL, NONCE_SIZE)
      const prk = await hkdfExtract(concat(enc, responseNonce), secret)
      const [keyBytes, baseNonce] = await Promise.all([
        hkdfExpand(prk, KEY_INFO, 16),
        hkdfExpand(prk, NONCE_INFO, 12),
      ])
      const aeadKey = await crypto.subtle.importKey('raw', keyBytes, { name: 'AES-GCM' }, false, [
        'encrypt',
      ])

      const plainStream = encodeResponseStream(response, pad)
      const sealedStream = sealResponseStream(plainStream, responseNonce, aeadKey, baseNonce)
      return new Response(sealedStream, {
        status: 200,
        headers: {
          'Content-Type': RESPONSE_TYPE,
          Incremental: '?1',
        },
      })
    },
  }

  return { inner, reply }
}

export function refuseResponse(err: unknown): Response {
  if (err instanceof OhttpError) {
    if (err.kind === 'key') {
      return new Response(
        JSON.stringify({ type: KEY_PROBLEM_TYPE, title: 'key identifier unknown' }),
        { status: 400, headers: { 'Content-Type': 'application/problem+json' } },
      )
    }
    if (err.kind === 'type') return new Response(null, { status: 415 })
  }
  return new Response(null, { status: 400 })
}

async function openFramedChunks(
  data: Uint8Array,
  recipient: RecipientContext,
): Promise<Uint8Array<ArrayBuffer>> {
  const parts: Uint8Array[] = []
  let offset = 0
  for (;;) {
    if (offset >= data.length) throw new OhttpError('message')
    let len: number
    let vsize: number
    try {
      const decoded = decodeVarint(data, offset)
      len = decoded.value
      vsize = decoded.size
    } catch {
      throw new OhttpError('message')
    }
    offset += vsize

    if (len === 0) {
      const rest = data.subarray(offset)
      if (rest.length < AEAD_OVERHEAD || rest.length > CHUNK_SIZE + AEAD_OVERHEAD)
        throw new OhttpError('message')
      try {
        parts.push(await recipient.open(FINAL_AAD, rest))
      } catch {
        throw new OhttpError('message')
      }
      return concat(...parts)
    }

    if (len <= AEAD_OVERHEAD || len > CHUNK_SIZE + AEAD_OVERHEAD || offset + len > data.length)
      throw new OhttpError('message')
    try {
      parts.push(await recipient.open(EMPTY, data.subarray(offset, offset + len)))
    } catch {
      throw new OhttpError('message')
    }
    offset += len
  }
}

function sealResponseStream(
  plainStream: ReadableStream<Uint8Array>,
  responseNonce: Uint8Array<ArrayBuffer>,
  aeadKey: CryptoKey,
  baseNonce: Uint8Array<ArrayBuffer>,
): ReadableStream<Uint8Array> {
  const reader = plainStream.getReader()
  const buffer = new Uint8Array(CHUNK_SIZE)
  let filled = 0
  let counter = 0
  let sentNonce = false
  let doneInput = false

  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      if (!sentNonce) {
        sentNonce = true
        controller.enqueue(responseNonce)
        return
      }
      if (doneInput) {
        controller.close()
        return
      }

      try {
        while (filled < CHUNK_SIZE) {
          const { done, value } = await reader.read()
          if (done) {
            doneInput = true
            break
          }
          let offset = 0
          while (offset < value.byteLength) {
            const space = CHUNK_SIZE - filled
            const take = Math.min(space, value.byteLength - offset)
            buffer.set(value.subarray(offset, offset + take), filled)
            filled += take
            offset += take
            if (filled === CHUNK_SIZE) {
              const ct = new Uint8Array(
                await crypto.subtle.encrypt(
                  { name: 'AES-GCM', iv: xorNonce(baseNonce, counter++), additionalData: EMPTY },
                  aeadKey,
                  buffer,
                ),
              )
              controller.enqueue(concat(encodeVarint(ct.byteLength), ct))
              filled = 0
            }
          }
          if (sentNonce && filled === 0) return
        }

        if (doneInput) {
          const tail = asArrayBuffer(buffer.subarray(0, filled))
          const ct = new Uint8Array(
            await crypto.subtle.encrypt(
              { name: 'AES-GCM', iv: xorNonce(baseNonce, counter++), additionalData: FINAL_AAD },
              aeadKey,
              tail,
            ),
          )
          controller.enqueue(concat(new Uint8Array([0]), ct))
          controller.close()
        }
      } catch (err) {
        await reader.cancel(err).catch(() => {})
        controller.error(err)
      }
    },
    async cancel(reason) {
      await reader.cancel(reason).catch(() => {})
    },
  })
}

async function readLimited(
  body: ReadableStream<Uint8Array> | null,
  limit: number,
): Promise<Uint8Array<ArrayBuffer> | null> {
  if (!body) return new Uint8Array(0)
  const reader = body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      total += value.byteLength
      if (total > limit) {
        await reader.cancel().catch(() => {})
        return null
      }
      chunks.push(value)
    }
  } catch {
    return null
  }
  return concat(...chunks)
}

function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i]
  return diff === 0
}
