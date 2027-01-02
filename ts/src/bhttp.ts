import { concat } from './hpke.ts'
import { decodeVarint, encodeVarint } from './varint.ts'

const KNOWN_REQUEST = 0
const INDETERMINATE_REQUEST = 2
const INDETERMINATE_RESPONSE = 3
const MOST_HEAD = 64 << 10
const PIECE_SIZE = 16 << 10

const CONNECTION_HEADERS = new Set([
  'connection',
  'host',
  'keep-alive',
  'proxy-connection',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
])

const textDecoder = new TextDecoder('utf-8', { fatal: false })
const textEncoder = new TextEncoder()

export interface InnerRequest {
  readonly method: string
  readonly url: string
  readonly headers: [string, string][]
  readonly hasBody: boolean
}

export interface InnerResponse {
  readonly status: number
  readonly headers: [string, string][]
  readonly body: ReadableStream<Uint8Array> | null
}

export function decodeRequest(data: Uint8Array): InnerRequest {
  let offset = 0
  let headLeft = MOST_HEAD

  const readVar = (): number => {
    const { value, size } = decodeVarint(data, offset)
    if (size > headLeft || value > MOST_HEAD) throw new Error('bhttp: invalid message')
    offset += size
    headLeft -= size
    return value
  }

  const readText = (): string => {
    const len = readVar()
    if (len > headLeft || offset + len > data.length) throw new Error('bhttp: invalid message')
    const s = textDecoder.decode(data.subarray(offset, offset + len))
    offset += len
    headLeft -= len
    return s
  }

  const framing = decodeVarint(data, offset)
  offset += framing.size
  if (framing.value !== KNOWN_REQUEST && framing.value !== INDETERMINATE_REQUEST)
    throw new Error('bhttp: invalid message')
  const known = framing.value === KNOWN_REQUEST

  const method = readText()
  const scheme = readText()
  let host = readText()
  const path = readText()

  const readFields = (): [string, string][] => {
    const list: [string, string][] = []
    if (offset >= data.length) return list
    if (!known) {
      for (;;) {
        const name = readText()
        if (!name) return list
        const value = readText()
        assertValidHeader(name, value)
        list.push([name, value])
      }
    }
    const size = readVar()
    if (size > headLeft) throw new Error('bhttp: invalid message')
    const rest = headLeft - size
    const end = offset + size
    headLeft = size
    for (;;) {
      if (offset >= end) break
      const name = readText()
      const value = readText()
      assertValidHeader(name, value)
      list.push([name, value])
    }
    if (offset !== end) throw new Error('bhttp: invalid message')
    headLeft = rest
    return list
  }

  const headers = readFields()
  const hostValues = headers
    .filter(([name]) => name.toLowerCase() === 'host')
    .map(([, value]) => value)
  if (!host) {
    host = hostValues[0] ?? ''
  } else if (hostValues.length > 0 && (hostValues.length > 1 || hostValues[0] !== host)) {
    throw new Error('bhttp: invalid message')
  }

  if (
    !validHeaderName(method) ||
    method === 'CONNECT' ||
    !host ||
    !validHostHeader(host) ||
    host.includes('@')
  )
    throw new Error('bhttp: invalid message')
  if ((scheme !== 'http' && scheme !== 'https') || !path.startsWith('/'))
    throw new Error('bhttp: invalid message')

  const url = `${scheme}://${host}${path}`
  try {
    const parsed = new URL(url)
    if (parsed.protocol !== `${scheme}:`) throw new Error('bhttp: invalid message')
  } catch {
    throw new Error('bhttp: invalid message')
  }

  const filteredHeaders = headers.filter(([name]) => name.toLowerCase() !== 'host')

  let hasBody = false
  if (offset < data.length) {
    if (known) {
      const contentLen = decodeVarint(data, offset)
      offset += contentLen.size
      if (offset + contentLen.value > data.length) throw new Error('bhttp: invalid message')
      if (contentLen.value > 0) hasBody = true
      offset += contentLen.value
    } else {
      for (;;) {
        if (offset >= data.length) break
        const chunkLen = decodeVarint(data, offset)
        offset += chunkLen.size
        if (chunkLen.value === 0) break
        if (offset + chunkLen.value > data.length) throw new Error('bhttp: invalid message')
        hasBody = true
        offset += chunkLen.value
      }
    }
    headLeft = MOST_HEAD
    if (offset < data.length) readFields()
    for (let i = offset; i < data.length; i++) {
      if (data[i] !== 0) throw new Error('bhttp: invalid message')
    }
  }

  return { method, url, headers: filteredHeaders, hasBody }
}

export function encodeResponseStream(
  response: InnerResponse,
  pad: number,
): ReadableStream<Uint8Array> {
  if (response.status < 200 || response.status > 599) throw new Error('bhttp: invalid status')

  const head = encodeResponseHead(response.status, response.headers)
  const reader = response.body?.getReader()
  let written = 0
  let sentHead = false
  let doneBody = !reader
  let sentTrailer = false
  let pending: Uint8Array = new Uint8Array(0)

  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      if (!sentHead) {
        sentHead = true
        written += head.byteLength
        controller.enqueue(head)
        return
      }

      if (!doneBody && reader) {
        if (pending.byteLength > 0) {
          const piece = pending.subarray(0, PIECE_SIZE)
          pending = pending.subarray(piece.byteLength)
          const frame = concat(encodeVarint(piece.byteLength), piece)
          written += frame.byteLength
          controller.enqueue(frame)
          return
        }
        let next = await reader.read()
        while (!next.done && next.value.byteLength === 0) next = await reader.read()
        if (next.done) {
          doneBody = true
        } else {
          const piece = next.value.subarray(0, PIECE_SIZE)
          pending = next.value.subarray(piece.byteLength)
          const frame = concat(encodeVarint(piece.byteLength), piece)
          written += frame.byteLength
          controller.enqueue(frame)
          return
        }
      }

      if (!sentTrailer) {
        sentTrailer = true
        const end = new Uint8Array([0, 0])
        written += end.byteLength
        controller.enqueue(end)
        return
      }

      if (pad > 0 && written % pad !== 0) {
        const rem = pad - (written % pad)
        const take = Math.min(rem, PIECE_SIZE)
        written += take
        controller.enqueue(new Uint8Array(take))
        return
      }

      controller.close()
    },
    async cancel(reason) {
      await reader?.cancel(reason).catch(() => {})
    },
  })
}

function encodeResponseHead(status: number, headers: [string, string][]): Uint8Array<ArrayBuffer> {
  const drop = new Set(CONNECTION_HEADERS)
  for (const [name, value] of headers) {
    if (name.toLowerCase() === 'connection') {
      for (const item of value.split(',')) {
        const trimmed = item.trim().toLowerCase()
        if (trimmed) drop.add(trimmed)
      }
    }
  }

  const grouped = new Map<string, string[]>()
  for (const [name, rawVal] of headers) {
    const lower = name.toLowerCase()
    if (drop.has(lower)) continue
    const value = trimOws(rawVal)
    if (!validHeaderName(lower) || !validHeaderValue(value))
      throw new Error('bhttp: invalid header')
    const existing = grouped.get(lower)
    if (existing) existing.push(value)
    else grouped.set(lower, [value])
  }

  const parts: Uint8Array[] = [new Uint8Array([INDETERMINATE_RESPONSE]), encodeVarint(status)]
  const names = [...grouped.keys()].sort()
  for (const name of names) {
    const nameBytes = textEncoder.encode(name)
    for (const value of grouped.get(name)!) {
      const valueBytes = textEncoder.encode(value)
      parts.push(
        encodeVarint(nameBytes.byteLength),
        nameBytes,
        encodeVarint(valueBytes.byteLength),
        valueBytes,
      )
    }
  }
  parts.push(new Uint8Array([0]))
  return concat(...parts)
}

function assertValidHeader(name: string, value: string): void {
  if (!validHeaderName(name) || !validHeaderValue(value) || value !== trimOws(value))
    throw new Error('bhttp: invalid message')
}

function trimOws(s: string): string {
  let start = 0
  let end = s.length
  while (start < end && (s.charCodeAt(start) === 0x20 || s.charCodeAt(start) === 0x09)) start++
  while (end > start && (s.charCodeAt(end - 1) === 0x20 || s.charCodeAt(end - 1) === 0x09)) end--
  return s.slice(start, end)
}

function validHeaderName(s: string): boolean {
  if (!s) return false
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i)
    if (c <= 0x20 || c >= 0x7f || '()<>@,;:\\"/[]?={}'.includes(s[i])) return false
  }
  return true
}

function validHeaderValue(s: string): boolean {
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i)
    if ((c < 0x20 && c !== 0x09) || c === 0x7f) return false
  }
  return true
}

function validHostHeader(s: string): boolean {
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i)
    if (c <= 0x20 || c >= 0x7f) return false
  }
  return true
}
