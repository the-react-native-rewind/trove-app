package com.margelo.nitro.app.crypto

import com.margelo.nitro.core.ArrayBuffer
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.UUID

class HybridCrypto : HybridCryptoSpec() {
  companion object : HybridCryptoSpec.Companion {
    private val random = SecureRandom()

    private fun bufferOf(bytes: ByteArray): ArrayBuffer {
      val buffer = ArrayBuffer.allocate(bytes.size)
      buffer.getBuffer(false).put(bytes)
      return buffer
    }

    override fun randomUUID(): String = UUID.randomUUID().toString()

    override fun getRandomBytes(byteLength: Double): ArrayBuffer {
      require(byteLength >= 0 && byteLength == Math.floor(byteLength)) {
        "byteLength must be a non-negative integer, got $byteLength."
      }
      val bytes = ByteArray(byteLength.toInt())
      random.nextBytes(bytes)
      return bufferOf(bytes)
    }

    override fun sha256(data: ArrayBuffer): ArrayBuffer {
      val digest = MessageDigest.getInstance("SHA-256").digest(data.toByteArray())
      return bufferOf(digest)
    }
  }
}
