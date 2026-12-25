internal import UIKit

enum CelebrationWindow {
  /// The window currently on screen, including Mac Catalyst.
  static func keyWindow() -> UIWindow? {
    let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
    return scenes.flatMap(\.windows).first { $0.isKeyWindow } ?? scenes.first?.windows.first
  }
}
