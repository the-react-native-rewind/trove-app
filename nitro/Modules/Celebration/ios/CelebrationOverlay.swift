internal import QuartzCore
internal import UIKit

enum CelebrationOverlay {
  static func play(_ kind: CelebrationKind) {
    if UIAccessibility.isReduceMotionEnabled { return }
    guard let window = CelebrationWindow.keyWindow() else { return }

    let overlay = CelebrationOverlayView(frame: window.bounds)
    window.addSubview(overlay)

    switch kind {
    case .spark:
      let emitters = CelebrationEmitter.spark(in: overlay.bounds)
      for emitter in emitters {
        overlay.layer.addSublayer(emitter)
      }
      DispatchQueue.main.asyncAfter(deadline: .now() + 0.18) {
        for emitter in emitters {
          emitter.birthRate = 0
        }
      }
      DispatchQueue.main.asyncAfter(deadline: .now() + 1.35) {
        overlay.removeFromSuperview()
      }
    case .confetti:
      let emitter = CelebrationEmitter.confetti(in: overlay.bounds)
      overlay.layer.addSublayer(emitter)
      DispatchQueue.main.asyncAfter(deadline: .now() + 0.9) {
        emitter.birthRate = 0
      }
      DispatchQueue.main.asyncAfter(deadline: .now() + 3.8) {
        overlay.removeFromSuperview()
      }
    }
  }
}
