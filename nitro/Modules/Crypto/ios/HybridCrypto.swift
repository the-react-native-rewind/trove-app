internal import CryptoKit
internal import Foundation
internal import NitroModules
internal import Security

final class HybridCrypto: HybridCryptoSpec {
  static func randomUUID() throws -> String {
    return UUID().uuidString.lowercased()
  }

  static func getRandomBytes(byteLength: Double) throws -> ArrayBuffer {
    guard byteLength >= 0, byteLength == byteLength.rounded() else {
      throw RuntimeError("byteLength must be a non-negative integer, got \(byteLength).")
    }
    let count = Int(byteLength)
    var bytes = Data(count: count)
    if count > 0 {
      let status = bytes.withUnsafeMutableBytes { buffer -> OSStatus in
        guard let base = buffer.baseAddress else { return errSecParam }
        return SecRandomCopyBytes(kSecRandomDefault, count, base)
      }
      guard status == errSecSuccess else {
        throw RuntimeError("The system random number generator failed with status \(status).")
      }
    }
    return try ArrayBuffer.copy(data: bytes)
  }

  static func sha256(data: ArrayBuffer) throws -> ArrayBuffer {
    let digest = SHA256.hash(data: data.toData(copyIfNeeded: false))
    return try ArrayBuffer.copy(data: Data(digest))
  }
}
