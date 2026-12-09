import { Android, iOS, type HybridObject } from 'nitro-core'

export * from '#nitro/Crypto'

/**
 * Cryptographically secure randomness and SHA-256, backed by the platform
 * (Security and CryptoKit on iOS, java.security on Android).
 */
@iOS({ language: 'swift', implementation: { className: 'HybridCrypto' } })
@Android({ language: 'kotlin', implementation: { className: 'HybridCrypto' } })
export declare class Crypto extends HybridObject {
  /** A random version 4 UUID in lowercase, such as `3f2b…`. */
  static randomUUID(): string

  /** `byteLength` cryptographically secure random bytes. Throws when `byteLength` is negative. */
  static getRandomBytes(byteLength: number): ArrayBuffer

  /** The 32-byte SHA-256 digest of `data`. */
  static sha256(data: ArrayBuffer): ArrayBuffer
}
