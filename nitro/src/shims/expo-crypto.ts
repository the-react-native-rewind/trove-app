// Stands in for expo-crypto, backed by the local Crypto module.
// Implements the calls Trove makes: randomUUID, getRandomValues, and a
// SHA-256 digestStringAsync with hex or base64 output.

import { Crypto } from 'app-crypto'

export const CryptoDigestAlgorithm = { SHA256: 'SHA-256' } as const
export type CryptoDigestAlgorithm = (typeof CryptoDigestAlgorithm)[keyof typeof CryptoDigestAlgorithm]

export const CryptoEncoding = { HEX: 'hex', BASE64: 'base64' } as const
export type CryptoEncoding = (typeof CryptoEncoding)[keyof typeof CryptoEncoding]

export function randomUUID(): string {
  return Crypto.randomUUID()
}

export function getRandomValues<T extends ArrayBufferView>(array: T): T {
  const random = new Uint8Array(Crypto.getRandomBytes(array.byteLength))
  new Uint8Array(array.buffer, array.byteOffset, array.byteLength).set(random)
  return array
}

const base64Alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'

function toBase64(bytes: Uint8Array): string {
  let output = ''
  for (let index = 0; index < bytes.length; index += 3) {
    const a = bytes[index] ?? 0
    const b = bytes[index + 1] ?? 0
    const c = bytes[index + 2] ?? 0
    output += base64Alphabet[a >> 2]
    output += base64Alphabet[((a & 3) << 4) | (b >> 4)]
    output += index + 1 < bytes.length ? base64Alphabet[((b & 15) << 2) | (c >> 6)] : '='
    output += index + 2 < bytes.length ? base64Alphabet[c & 63] : '='
  }
  return output
}

function toHex(bytes: Uint8Array): string {
  let output = ''
  for (const byte of bytes) output += byte.toString(16).padStart(2, '0')
  return output
}

export async function digestStringAsync(
  algorithm: CryptoDigestAlgorithm,
  data: string,
  options: { encoding: CryptoEncoding } = { encoding: CryptoEncoding.HEX },
): Promise<string> {
  if (algorithm !== CryptoDigestAlgorithm.SHA256) {
    throw new Error(`digestStringAsync: ${algorithm} is not supported, only SHA-256.`)
  }
  const input = new TextEncoder().encode(data)
  const digest = new Uint8Array(Crypto.sha256(input.slice().buffer))
  return options.encoding === CryptoEncoding.BASE64 ? toBase64(digest) : toHex(digest)
}
