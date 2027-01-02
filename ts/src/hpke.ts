const KEM_X25519 = 0x0020
const KDF_HKDF_SHA256 = 0x0001
const AEAD_AES_128_GCM = 0x0001

const KEM_SUITE_ID = new Uint8Array([0x4b, 0x45, 0x4d, 0x00, 0x20])
const HPKE_SUITE_ID = new Uint8Array([0x48, 0x50, 0x4b, 0x45, 0x00, 0x20, 0x00, 0x01, 0x00, 0x01])
const VERSION = encodeAscii('HPKE-v1')
const LABEL_EAE_PRK = encodeAscii('eae_prk')
const LABEL_SHARED_SECRET = encodeAscii('shared_secret')
const LABEL_PSK_ID_HASH = encodeAscii('psk_id_hash')
const LABEL_INFO_HASH = encodeAscii('info_hash')
const LABEL_SECRET = encodeAscii('secret')
const LABEL_KEY = encodeAscii('key')
const LABEL_BASE_NONCE = encodeAscii('base_nonce')
const LABEL_EXP = encodeAscii('exp')
const LABEL_SEC = encodeAscii('sec')
const EMPTY = new Uint8Array(0)
const ZERO_32 = new Uint8Array(32)

const PKCS8_X25519_PREFIX = new Uint8Array([
  0x30, 0x2e, 0x02, 0x01, 0x00, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x6e, 0x04, 0x22, 0x04, 0x20,
])

export interface GatewayKey {
  readonly id: number
  readonly kemId: number
  readonly privateKey: CryptoKey
  readonly publicKey: Uint8Array<ArrayBuffer>
  readonly configBytes: Uint8Array<ArrayBuffer>
  readonly head: Uint8Array<ArrayBuffer>
}

export interface RecipientContext {
  open: (aad: Uint8Array, ciphertext: Uint8Array) => Promise<Uint8Array<ArrayBuffer>>
  exportSecret: (context: Uint8Array, length: number) => Promise<Uint8Array<ArrayBuffer>>
}

export async function parseKeyText(text: string): Promise<GatewayKey> {
  const bytes = decodeBase64(text)
  if (!bytes || bytes.length < 3) throw new Error('ohttp: invalid private key')
  const id = bytes[0]
  const kemId = (bytes[1] << 8) | bytes[2]
  if (kemId !== KEM_X25519 || bytes.length !== 35) throw new Error('ohttp: invalid private key')

  const rawPrivate = bytes.subarray(3)
  const pkcs8 = new Uint8Array(48)
  pkcs8.set(PKCS8_X25519_PREFIX, 0)
  pkcs8.set(rawPrivate, 16)

  const extractableKey = await crypto.subtle.importKey('pkcs8', pkcs8, { name: 'X25519' }, true, [
    'deriveBits',
  ])
  const jwk = await crypto.subtle.exportKey('jwk', extractableKey)
  if (!jwk.x) throw new Error('ohttp: invalid private key')
  const publicKey = decodeBase64Url(jwk.x)
  if (!publicKey || publicKey.length !== 32) throw new Error('ohttp: invalid private key')

  const privateKey = await crypto.subtle.importKey('pkcs8', pkcs8, { name: 'X25519' }, false, [
    'deriveBits',
  ])

  return {
    id,
    kemId,
    privateKey,
    publicKey,
    configBytes: buildPrefixedConfig(id, kemId, publicKey),
    head: buildHead(id, kemId),
  }
}

export async function setupRecipient(
  key: GatewayKey,
  enc: Uint8Array,
  info: Uint8Array,
): Promise<RecipientContext> {
  if (enc.length !== 32) throw new Error('hpke: invalid enc')
  const peerPublic = await crypto.subtle.importKey(
    'raw',
    asArrayBuffer(enc),
    { name: 'X25519' },
    false,
    [],
  )
  const dh = new Uint8Array(
    await crypto.subtle.deriveBits({ name: 'X25519', public: peerPublic }, key.privateKey, 256),
  )
  if (isAllZero(dh)) throw new Error('hpke: invalid shared secret')

  const kemContext = concat(enc, key.publicKey)
  const eaePrk = await labeledExtract(KEM_SUITE_ID, EMPTY, LABEL_EAE_PRK, dh)
  const sharedSecret = await labeledExpand(
    KEM_SUITE_ID,
    eaePrk,
    LABEL_SHARED_SECRET,
    kemContext,
    32,
  )

  const pskIdHash = await labeledExtract(HPKE_SUITE_ID, EMPTY, LABEL_PSK_ID_HASH, EMPTY)
  const infoHash = await labeledExtract(HPKE_SUITE_ID, EMPTY, LABEL_INFO_HASH, info)
  const keyScheduleContext = concat(new Uint8Array([0]), pskIdHash, infoHash)

  const secret = await labeledExtract(HPKE_SUITE_ID, sharedSecret, LABEL_SECRET, EMPTY)
  const [keyBytes, baseNonce, exporterSecret] = await Promise.all([
    labeledExpand(HPKE_SUITE_ID, secret, LABEL_KEY, keyScheduleContext, 16),
    labeledExpand(HPKE_SUITE_ID, secret, LABEL_BASE_NONCE, keyScheduleContext, 12),
    labeledExpand(HPKE_SUITE_ID, secret, LABEL_EXP, keyScheduleContext, 32),
  ])

  const aeadKey = await crypto.subtle.importKey('raw', keyBytes, { name: 'AES-GCM' }, false, [
    'decrypt',
  ])

  let seq = 0
  return {
    async open(aad: Uint8Array, ciphertext: Uint8Array): Promise<Uint8Array<ArrayBuffer>> {
      if (seq >= Number.MAX_SAFE_INTEGER) throw new Error('hpke: sequence overflow')
      const nonce = xorNonce(baseNonce, seq)
      const plain = new Uint8Array(
        await crypto.subtle.decrypt(
          { name: 'AES-GCM', iv: nonce, additionalData: asArrayBuffer(aad) },
          aeadKey,
          asArrayBuffer(ciphertext),
        ),
      )
      seq++
      return plain
    },
    exportSecret(context: Uint8Array, length: number): Promise<Uint8Array<ArrayBuffer>> {
      return labeledExpand(HPKE_SUITE_ID, exporterSecret, LABEL_SEC, context, length)
    },
  }
}

export async function hkdfExtract(
  salt: Uint8Array,
  ikm: Uint8Array,
): Promise<Uint8Array<ArrayBuffer>> {
  const key = await crypto.subtle.importKey(
    'raw',
    asArrayBuffer(salt.length === 0 ? ZERO_32 : salt),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, asArrayBuffer(ikm)))
}

export async function hkdfExpand(
  prk: Uint8Array,
  info: Uint8Array,
  length: number,
): Promise<Uint8Array<ArrayBuffer>> {
  const key = await crypto.subtle.importKey(
    'raw',
    asArrayBuffer(prk),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const blocks = Math.ceil(length / 32)
  const out = new Uint8Array(length)
  let previous: Uint8Array = EMPTY
  let offset = 0
  for (let i = 1; i <= blocks; i++) {
    const input = concat(previous, info, new Uint8Array([i]))
    const block = new Uint8Array(await crypto.subtle.sign('HMAC', key, input))
    const take = Math.min(32, length - offset)
    out.set(block.subarray(0, take), offset)
    offset += take
    previous = block
  }
  return out
}

export function xorNonce(base: Uint8Array, seq: number): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(base.length)
  out.set(base)
  let s = seq
  for (let i = out.length - 1; i >= 0 && s > 0; i--) {
    out[i] ^= s & 0xff
    s = Math.floor(s / 256)
  }
  return out
}

export function concat(...parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  let total = 0
  for (const p of parts) total += p.byteLength
  const out = new Uint8Array(total)
  let offset = 0
  for (const p of parts) {
    out.set(p, offset)
    offset += p.byteLength
  }
  return out
}

export function encodeAscii(s: string): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(s.length)
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i)
  return out
}

export function asArrayBuffer(view: Uint8Array): Uint8Array<ArrayBuffer> {
  if (
    view.buffer instanceof ArrayBuffer &&
    view.byteOffset === 0 &&
    view.byteLength === view.buffer.byteLength
  )
    return view as Uint8Array<ArrayBuffer>
  const copy = new Uint8Array(view.byteLength)
  copy.set(view)
  return copy
}

export function decodeBase64(text: string): Uint8Array<ArrayBuffer> | null {
  if (!text || text.length % 4 !== 0 || !/^[A-Z0-9+/]*={0,2}$/i.test(text)) return null
  try {
    const raw = atob(text)
    const out = new Uint8Array(raw.length)
    for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i)
    return out
  } catch {
    return null
  }
}

function decodeBase64Url(text: string): Uint8Array<ArrayBuffer> | null {
  const padded =
    text.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (text.length % 4)) % 4)
  return decodeBase64(padded)
}

function labeledExtract(
  suiteId: Uint8Array,
  salt: Uint8Array,
  label: Uint8Array,
  ikm: Uint8Array,
): Promise<Uint8Array<ArrayBuffer>> {
  return hkdfExtract(salt, concat(VERSION, suiteId, label, ikm))
}

function labeledExpand(
  suiteId: Uint8Array,
  prk: Uint8Array,
  label: Uint8Array,
  info: Uint8Array,
  length: number,
): Promise<Uint8Array<ArrayBuffer>> {
  const lenBytes = new Uint8Array([(length >> 8) & 0xff, length & 0xff])
  return hkdfExpand(prk, concat(lenBytes, VERSION, suiteId, label, info), length)
}

function buildHead(id: number, kemId: number): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(7)
  const view = new DataView(out.buffer)
  view.setUint8(0, id)
  view.setUint16(1, kemId)
  view.setUint16(3, KDF_HKDF_SHA256)
  view.setUint16(5, AEAD_AES_128_GCM)
  return out
}

function buildPrefixedConfig(
  id: number,
  kemId: number,
  publicKey: Uint8Array,
): Uint8Array<ArrayBuffer> {
  const bodyLen = publicKey.length + 9
  const out = new Uint8Array(2 + bodyLen)
  const view = new DataView(out.buffer)
  view.setUint16(0, bodyLen)
  view.setUint8(2, id)
  view.setUint16(3, kemId)
  out.set(publicKey, 5)
  const tail = 5 + publicKey.length
  view.setUint16(tail, 4)
  view.setUint16(tail + 2, KDF_HKDF_SHA256)
  view.setUint16(tail + 4, AEAD_AES_128_GCM)
  return out
}

function isAllZero(bytes: Uint8Array): boolean {
  let acc = 0
  for (let i = 0; i < bytes.length; i++) acc |= bytes[i]
  return acc === 0
}
