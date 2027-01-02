const MAX_VARINT = Number.MAX_SAFE_INTEGER

export function varintLength(firstByte: number): number {
  return 1 << (firstByte >> 6)
}

export function encodeVarint(value: number): Uint8Array<ArrayBuffer> {
  if (!Number.isSafeInteger(value) || value < 0 || value > MAX_VARINT)
    throw new RangeError('varint: out of range')
  if (value < 0x40) return new Uint8Array([value])
  if (value < 0x4000) {
    const out = new Uint8Array(2)
    out[0] = (value >> 8) | 0x40
    out[1] = value & 0xff
    return out
  }
  if (value < 0x4000_0000) {
    const out = new Uint8Array(4)
    new DataView(out.buffer).setUint32(0, (value | 0x8000_0000) >>> 0)
    return out
  }
  const out = new Uint8Array(8)
  new DataView(out.buffer).setBigUint64(0, BigInt(value) | (3n << 62n))
  return out
}

export function decodeVarint(data: Uint8Array, offset = 0): { value: number; size: number } {
  if (offset >= data.length) throw new Error('varint: unexpected eof')
  const first = data[offset]
  const size = varintLength(first)
  if (offset + size > data.length) throw new Error('varint: unexpected eof')
  let value = first & 0x3f
  for (let i = 1; i < size; i++) value = value * 256 + data[offset + i]
  if (!Number.isSafeInteger(value)) throw new RangeError('varint: overflow')
  return { value, size }
}
