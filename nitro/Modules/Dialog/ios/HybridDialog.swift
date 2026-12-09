internal import NitroModules
internal import UIKit

final class HybridDialog: HybridDialogSpec {
  static func show(title: String, message: String, buttons: [DialogButton]) throws -> any Promise<Double> {
    let promise: any Promise<Double> = .pending()
    guard let presenter = topViewController() else {
      promise.resolve(result: -1)
      return promise
    }

    let alert = UIAlertController(title: title, message: message.isEmpty ? nil : message, preferredStyle: .alert)
    for (index, button) in buttons.enumerated() {
      let style: UIAlertAction.Style
      switch button.style {
      case .cancel: style = .cancel
      case .destructive: style = .destructive
      case .default: style = .default
      }
      alert.addAction(UIAlertAction(title: button.text, style: style) { _ in
        promise.resolve(result: Double(index))
      })
    }
    if buttons.isEmpty {
      alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in
        promise.resolve(result: -1)
      })
    }
    presenter.present(alert, animated: true)
    return promise
  }

  /// The view controller currently on top, so the alert shows above sheets.
  private static func topViewController() -> UIViewController? {
    let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
    let window = scenes.flatMap(\.windows).first { $0.isKeyWindow } ?? scenes.first?.windows.first
    var top = window?.rootViewController
    while let presented = top?.presentedViewController {
      top = presented
    }
    return top
  }
}
