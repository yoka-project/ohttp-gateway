import type { GatewayKey } from './hpke.ts'
import type { Platform, Setting } from './runtime.ts'
import { decodeBase64, encodeAscii, parseKeyText } from './hpke.ts'
import { openRequest, refuseResponse, SIGNED_KEYS_TYPE } from './ohttp.ts'
import { fetchPicture } from './picture.ts'

const MOST_REQUEST = 16 << 10
const PAD = 32 << 10

export async function createGateway(
  setting: Setting,
  platform: Platform,
): Promise<(request: Request) => Promise<Response>> {
  const tokens = splitList(setting('TOKENS') ?? '')
  if (tokens.length === 0) throw new Error('gateway: TOKENS is empty')

  const keyTexts = splitList(setting('KEYS') ?? '')
  const keys: GatewayKey[] = []
  for (let i = 0; i < keyTexts.length; i++) {
    try {
      keys.push(await parseKeyText(keyTexts[i]))
    } catch (err) {
      throw new Error(
        `gateway: KEYS: number ${i + 1}: ${err instanceof Error ? err.message : 'invalid'}`,
      )
    }
  }

  const published = decodeBase64(setting('PUBLISHED') ?? '')
  if (!published) throw new Error('gateway: PUBLISHED is not base64')
  if (!keys.some((k) => containsSubarray(published, k.configBytes)))
    throw new Error('gateway: PUBLISHED names none of KEYS')

  const refused = splitList(setting('REFUSED') ?? '').map((d) => d.toLowerCase().replace(/\.$/, ''))
  const bearerTokens = tokens.map((t) => encodeAscii(`Bearer ${t}`))

  return async (request: Request): Promise<Response> => {
    const auth = encodeAscii(request.headers.get('authorization') ?? '')
    if (!bearerTokens.some((expected) => constantTimeEqual(expected, auth)))
      return new Response(null, { status: 404 })

    const { pathname } = new URL(request.url)
    if (pathname === '/keys') {
      if (request.method !== 'GET')
        return new Response(null, { status: 405, headers: { Allow: 'GET' } })
      return new Response(published, {
        status: 200,
        headers: { 'Content-Type': SIGNED_KEYS_TYPE },
      })
    }

    if (pathname === '/') {
      if (request.method !== 'POST')
        return new Response(null, { status: 405, headers: { Allow: 'POST' } })
      let opened
      try {
        opened = await openRequest(keys, request, MOST_REQUEST, PAD)
      } catch (err) {
        return refuseResponse(err)
      }
      const picture = await fetchPicture(opened.inner, refused, platform, request.signal)
      return opened.reply.send(picture)
    }

    return new Response(null, { status: 404 })
  }
}

function splitList(raw: string): string[] {
  return raw.split(/[,\s]+/).filter(Boolean)
}

function containsSubarray(haystack: Uint8Array, needle: Uint8Array): boolean {
  if (needle.length === 0 || needle.length > haystack.length) return false
  for (let i = 0; i <= haystack.length - needle.length; i++) {
    let matched = true
    for (let j = 0; j < needle.length; j++) {
      if (haystack[i + j] !== needle[j]) {
        matched = false
        break
      }
    }
    if (matched) return true
  }
  return false
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  const len = Math.max(a.length, b.length)
  let diff = a.length ^ b.length
  for (let i = 0; i < len; i++) diff |= (a[i] ?? 0) ^ (b[i] ?? 0)
  return diff === 0
}
