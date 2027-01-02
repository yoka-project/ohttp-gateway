import type { InnerRequest, InnerResponse } from './bhttp.ts'
import type { Platform } from './runtime.ts'
import { checkHost } from './address.ts'
import { concat } from './hpke.ts'

const MOST_PICTURE = 5 << 20
const MAX_HOPS = 5
const SNIFF_SIZE = 512
const UPSTREAM_TIMEOUT_MS = 20_000
const REQUEST_TIMEOUT_MS = 60_000
const NOBODY = '192.0.2.1'

const DECLARED_IMAGES = new Set([
  'image/svg+xml',
  'image/avif',
  'image/heic',
  'image/heif',
  'image/jxl',
])

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308])

export async function fetchPicture(
  inner: InnerRequest,
  refused: readonly string[],
  platform: Platform,
  clientSignal?: AbortSignal,
): Promise<InnerResponse> {
  if (inner.method !== 'GET' || inner.hasBody) return { status: 403, headers: [], body: null }

  const requestTimeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS)
  let currentUrl = inner.url

  for (let hop = 0; hop <= MAX_HOPS; hop++) {
    const host = checkHost(currentUrl, refused)
    if (!host) return { status: 403, headers: [], body: null }

    const allowed = await platform.allow(host)
    if (!allowed) return { status: 429, headers: [], body: null }

    const signals: AbortSignal[] = [requestTimeout, AbortSignal.timeout(UPSTREAM_TIMEOUT_MS)]
    if (clientSignal) signals.push(clientSignal)

    let response: Response
    try {
      const headers = new Headers({
        'User-Agent': 'Mozilla/5.0',
        Accept: 'image/*',
        'X-Real-IP': NOBODY,
      })
      response = await platform.fetch(
        new Request(currentUrl, {
          method: 'GET',
          headers,
          redirect: 'manual',
          signal: AbortSignal.any(signals),
        }),
      )
    } catch {
      return { status: 502, headers: [], body: null }
    }

    if (REDIRECT_STATUSES.has(response.status)) {
      await response.body?.cancel().catch(() => {})
      if (hop === MAX_HOPS) return { status: 502, headers: [], body: null }
      const location = response.headers.get('location')
      if (!location) return { status: 502, headers: [], body: null }
      try {
        currentUrl = new URL(location, currentUrl).toString()
      } catch {
        return { status: 502, headers: [], body: null }
      }
      continue
    }

    return extractPicture(response)
  }

  return { status: 502, headers: [], body: null }
}

async function extractPicture(response: Response): Promise<InnerResponse> {
  if (response.status === 404 || response.status === 410) {
    await response.body?.cancel().catch(() => {})
    return { status: 404, headers: [], body: null }
  }
  if (response.status !== 200) {
    await response.body?.cancel().catch(() => {})
    return { status: 502, headers: [], body: null }
  }

  const contentLength = parseContentLength(response.headers)
  if (contentLength !== null && contentLength > MOST_PICTURE) {
    await response.body?.cancel().catch(() => {})
    return { status: 413, headers: [], body: null }
  }

  if (!response.body) return { status: 415, headers: [], body: null }

  const reader = response.body.getReader()
  const head = await readSniff(reader)
  if (head.error) {
    await reader.cancel().catch(() => {})
    return { status: 502, headers: [], body: null }
  }
  if (head.bytes.byteLength === 0) {
    await reader.cancel().catch(() => {})
    return { status: 415, headers: [], body: null }
  }

  let kind = sniffImage(head.bytes)
  if (!kind) {
    const declared = parseMediaType(response.headers.get('content-type'))
    if (!declared || !DECLARED_IMAGES.has(declared)) {
      await reader.cancel().catch(() => {})
      return { status: 415, headers: [], body: null }
    }
    kind = declared
  }

  let total = head.bytes.byteLength + head.remainder.byteLength
  if (total > MOST_PICTURE) {
    await reader.cancel().catch(() => {})
    return {
      status: 200,
      headers: [['Content-Type', kind]],
      body: new ReadableStream<Uint8Array>({
        start(controller) {
          controller.error(new Error('picture: too large'))
        },
      }),
    }
  }

  let sentInitial = false
  const body = new ReadableStream<Uint8Array>({
    async pull(controller) {
      if (!sentInitial) {
        sentInitial = true
        controller.enqueue(
          head.remainder.byteLength > 0 ? concat(head.bytes, head.remainder) : head.bytes,
        )
        if (head.done) controller.close()
        return
      }
      const next = await reader.read()
      if (next.done) {
        controller.close()
        return
      }
      total += next.value.byteLength
      if (total > MOST_PICTURE) {
        await reader.cancel().catch(() => {})
        controller.error(new Error('picture: too large'))
        return
      }
      controller.enqueue(next.value)
    },
    async cancel(reason) {
      await reader.cancel(reason).catch(() => {})
    },
  })

  return {
    status: 200,
    headers: [['Content-Type', kind]],
    body,
  }
}

async function readSniff(reader: ReadableStreamDefaultReader<Uint8Array>): Promise<{
  bytes: Uint8Array<ArrayBuffer>
  remainder: Uint8Array
  done: boolean
  error: boolean
}> {
  const parts: Uint8Array[] = []
  let collected = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done)
        return { bytes: concat(...parts), remainder: new Uint8Array(0), done: true, error: false }
      if (value.byteLength === 0) continue
      if (collected + value.byteLength >= SNIFF_SIZE) {
        const need = SNIFF_SIZE - collected
        parts.push(value.subarray(0, need))
        return {
          bytes: concat(...parts),
          remainder: value.subarray(need),
          done: false,
          error: false,
        }
      }
      parts.push(value)
      collected += value.byteLength
    }
  } catch {
    return { bytes: new Uint8Array(0), remainder: new Uint8Array(0), done: true, error: true }
  }
}

function sniffImage(bytes: Uint8Array): string | null {
  if (
    bytes.length >= 4 &&
    bytes[0] === 0x00 &&
    bytes[1] === 0x00 &&
    bytes[2] === 0x01 &&
    bytes[3] === 0x00
  )
    return 'image/x-icon'
  if (
    bytes.length >= 4 &&
    bytes[0] === 0x00 &&
    bytes[1] === 0x00 &&
    bytes[2] === 0x02 &&
    bytes[3] === 0x00
  )
    return 'image/x-icon'
  if (bytes.length >= 2 && bytes[0] === 0x42 && bytes[1] === 0x4d) return 'image/bmp'
  if (
    bytes.length >= 6 &&
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38 &&
    (bytes[4] === 0x37 || bytes[4] === 0x39) &&
    bytes[5] === 0x61
  ) {
    return 'image/gif'
  }
  if (
    bytes.length >= 14 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50 &&
    bytes[12] === 0x56 &&
    bytes[13] === 0x50
  ) {
    return 'image/webp'
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png'
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff)
    return 'image/jpeg'
  return null
}

function parseMediaType(header: string | null): string | null {
  if (!header) return null
  const semi = header.indexOf(';')
  return (semi === -1 ? header : header.slice(0, semi)).trim().toLowerCase()
}

function parseContentLength(headers: Headers): number | null {
  if (headers.get('content-encoding')) return null
  const raw = headers.get('content-length')
  if (!raw || !/^\d+$/.test(raw.trim())) return null
  const n = Number(raw.trim())
  return Number.isSafeInteger(n) ? n : null
}
