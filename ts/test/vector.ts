import { Buffer } from 'node:buffer'
import { REQUEST_TYPE } from '../src/ohttp.ts'

const KEYS = Buffer.from(
  '0100201c190d72acdbe4dbc69e680503bb781a932c70a12c8f3754434c67d8640d8698',
  'hex',
).toString('base64')
const CONFIG =
  '0029010020' + '668eb21aace159803974a4c67f08b4152d29bed10735fd08f98ccdd6fe095708' + '000400010001'
const SEALED =
  '01002000010001' +
  '8811eb457e100811c40a0aa71340a1b81d804bb986f736f2f566a7199761a032' +
  '1c2ad24942d4d692563012f2980c8fef437a336b9b2fc938ef77a5834f' +
  '1d2e33d8fd25577afe31bd1c79d094f76b6250ae6549b473ecd950501311' +
  '001c6c1395d0ef7c1022297966307b8a7f'

export const settings: Record<string, string> = {
  KEYS,
  PUBLISHED: Buffer.from(CONFIG, 'hex').toString('base64'),
  TOKENS: 'secret',
}

export function sealedRequest(): Request {
  return new Request('https://gateway.example/', {
    method: 'POST',
    headers: { Authorization: 'Bearer secret', 'Content-Type': REQUEST_TYPE },
    body: Buffer.from(SEALED, 'hex'),
  })
}
