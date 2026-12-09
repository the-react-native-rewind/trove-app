internal import NitroModules
internal import UIKit

final class HybridShare: HybridShareSpec {
  static func shareText(text: String, title: String) throws -> any Promise<Void> {
    let promise: any Promise<Void> = .pending()
    let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
    let window = scenes.flatMap(\.windows).first { $0.isKeyWindow } ?? scenes.first?.windows.first
    var presenter = window?.rootViewController
    while let presented = presenter?.presentedViewController {
      presenter = presented
    }
    guard let presenter else {
      promise.reject(error: RuntimeError("No view controller is available to share from."))
      return promise
    }
    let sheet = UIActivityViewController(activityItems: [text], applicationActivities: nil)
    // iPad shows the sheet as a popover and needs an anchor.
    sheet.popoverPresentationController?.sourceView = presenter.view
    sheet.popoverPresentationController?.sourceRect = CGRect(x: presenter.view.bounds.midX, y: presenter.view.bounds.midY, width: 0, height: 0)
    presenter.present(sheet, animated: true) {
      promise.resolve()
    }
    return promise
  }
}
