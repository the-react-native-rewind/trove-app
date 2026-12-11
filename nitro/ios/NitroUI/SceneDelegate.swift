import NitroUIRuntime
import UIKit

final class SceneDelegate: NitroUISceneDelegate {
  // The AppState module (Modules/AppState) listens for these. The names are
  // repeated there; the app target and the module share no Swift code.
  private static let incomingURL = Notification.Name("AppIncomingURL")
  private static let initialURLRequest = Notification.Name("AppInitialURLRequest")

  /// The link that launched the app, kept until JavaScript asks for it.
  private static var initialURL: String?
  private static var initialURLObserver: (any NSObjectProtocol)?

  override func scene(
    _ scene: UIScene,
    willConnectTo session: UISceneSession,
    options connectionOptions: UIScene.ConnectionOptions
  ) {
    #if targetEnvironment(macCatalyst)
    if let windowScene = scene as? UIWindowScene {
      // Narrow windows get the phone layout, wide ones the desktop layout.
      windowScene.sizeRestrictions?.minimumSize = CGSize(width: 390, height: 640)
      windowScene.title = "Trove"
    }
    #endif

    let launchURL =
      connectionOptions.urlContexts.first?.url
      ?? connectionOptions.userActivities.first { $0.activityType == NSUserActivityTypeBrowsingWeb }?.webpageURL
    if let launchURL {
      Self.initialURL = launchURL.absoluteString
    }
    if Self.initialURLObserver == nil {
      Self.initialURLObserver = NotificationCenter.default.addObserver(
        forName: Self.initialURLRequest, object: nil, queue: nil
      ) { note in
        guard let url = Self.initialURL else { return }
        (note.object as? NSMutableDictionary)?["url"] = url
      }
    }

    super.scene(scene, willConnectTo: session, options: connectionOptions)
  }

  /// A trove:// link opened while the app is running.
  @objc(scene:openURLContexts:)
  func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
    guard let url = URLContexts.first?.url else { return }
    deliver(url)
  }

  /// A web link handed to the app while it is running.
  @objc(scene:continueUserActivity:)
  func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
    guard userActivity.activityType == NSUserActivityTypeBrowsingWeb, let url = userActivity.webpageURL else { return }
    deliver(url)
  }

  private func deliver(_ url: URL) {
    NotificationCenter.default.post(name: Self.incomingURL, object: nil, userInfo: ["url": url.absoluteString])
  }
}
