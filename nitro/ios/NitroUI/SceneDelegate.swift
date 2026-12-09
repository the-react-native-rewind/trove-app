import NitroUIRuntime
import UIKit

final class SceneDelegate: NitroUISceneDelegate {
  override func scene(
    _ scene: UIScene,
    willConnectTo session: UISceneSession,
    options connectionOptions: UIScene.ConnectionOptions
  ) {
    #if targetEnvironment(macCatalyst)
    // The port has the phone layout only, so on a Mac the window keeps to a
    // phone's proportions instead of stretching one column across the screen.
    if let windowScene = scene as? UIWindowScene {
      windowScene.sizeRestrictions?.minimumSize = CGSize(width: 390, height: 640)
      windowScene.sizeRestrictions?.maximumSize = CGSize(width: 560, height: 1400)
      windowScene.title = "Trove"
    }
    #endif
    super.scene(scene, willConnectTo: session, options: connectionOptions)
  }
}
