const PUBLIC_HOST = /^(?:[a-z0-9_](?:[a-z0-9_-]*[a-z0-9_])?\.)+[a-z](?:[a-z0-9-]*[a-z0-9])?$/
const PRIVATE_DOMAINS = ['internal', 'local', 'localhost']

export function checkHost(rawUrl: string, refused: readonly string[]): string | null {
  let u: URL
  try {
    u = new URL(rawUrl)
  } catch {
    return null
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null
  const defaultPort = u.protocol === 'http:' ? '80' : '443'
  if (u.port && u.port !== defaultPort) return null
  if (u.username || u.password) return null

  const host = u.hostname.toLowerCase().replace(/\.$/, '')
  if (!PUBLIC_HOST.test(host)) return null

  for (const domain of [...PRIVATE_DOMAINS, ...refused]) {
    if (host === domain || host.endsWith(`.${domain}`)) return null
  }
  return host
}

export function isPublicIP(ip: string): boolean {
  const addr = ip.trim().toLowerCase()
  const v4 = parseIPv4(addr)
  if (v4) return isPublicIPv4(v4)
  const v6 = parseIPv6(addr)
  if (!v6) return false
  if (v6[0] === 0 && v6[1] === 0 && v6[2] === 0 && v6[3] === 0 && v6[4] === 0 && v6[5] === 0xffff)
    return isPublicIPv4([v6[6] >> 8, v6[6] & 0xff, v6[7] >> 8, v6[7] & 0xff])
  if ((v6[0] & 0xe000) !== 0x2000) return false
  if (v6[0] === 0x2001 && (v6[1] & 0xfe00) === 0x0000) return false
  if (v6[0] === 0x2001 && v6[1] === 0x0db8) return false
  if (v6[0] === 0x2002) return false
  if (v6[0] === 0x3fff && (v6[1] & 0xf000) === 0x0000) return false
  return true
}

function isPublicIPv4([a, b, c]: number[]): boolean {
  if (a === 0 || a === 10 || a === 127) return false
  if (a === 100 && b >= 64 && b <= 127) return false
  if (a === 169 && b === 254) return false
  if (a === 172 && b >= 16 && b <= 31) return false
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return false
  if (a === 192 && b === 88 && c === 99) return false
  if (a === 192 && b === 168) return false
  if (a === 198 && (b === 18 || b === 19)) return false
  if (a === 198 && b === 51 && c === 100) return false
  if (a === 203 && b === 0 && c === 113) return false
  if (a >= 224) return false
  return true
}

function parseIPv4(s: string): number[] | null {
  const parts = s.split('.')
  if (parts.length !== 4) return null
  const out: number[] = []
  for (const part of parts) {
    if (!/^(?:0|[1-9]\d{0,2})$/.test(part)) return null
    const n = Number(part)
    if (n > 255) return null
    out.push(n)
  }
  return out
}

function parseIPv6(s: string): Uint16Array | null {
  if (!s.includes(':') || s.includes('%')) return null
  const halves = s.split('::')
  if (halves.length > 2) return null
  const left = parseGroups(halves[0])
  const right = halves.length === 2 ? parseGroups(halves[1]) : []
  if (!left || !right) return null
  if (halves.length === 1 && left.length !== 8) return null
  if (halves.length === 2 && left.length + right.length >= 8) return null
  const out = new Uint16Array(8)
  for (let i = 0; i < left.length; i++) out[i] = left[i]
  const offset = 8 - right.length
  for (let i = 0; i < right.length; i++) out[offset + i] = right[i]
  return out
}

function parseGroups(part: string): number[] | null {
  if (!part) return []
  const items = part.split(':')
  const out: number[] = []
  for (let i = 0; i < items.length; i++) {
    const item = items[i]
    if (i === items.length - 1 && item.includes('.')) {
      const v4 = parseIPv4(item)
      if (!v4) return null
      out.push((v4[0] << 8) | v4[1], (v4[2] << 8) | v4[3])
      continue
    }
    if (!/^[0-9a-f]{1,4}$/i.test(item)) return null
    out.push(Number.parseInt(item, 16))
  }
  return out
}
