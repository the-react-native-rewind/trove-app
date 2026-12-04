internal import NitroModules
internal import UIKit

final class HybridClipboard: HybridClipboardSpec {
  static func setString(text: String) throws {
    UIPasteboard.general.string = text
  }

  static func getString() throws -> String {
    return UIPasteboard.general.string ?? ""
  }
}
