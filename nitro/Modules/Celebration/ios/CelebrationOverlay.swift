internal import QuartzCore
internal import UIKit

enum CelebrationOverlay {
  static func play(_ kind: CelebrationKind) {
    guard let window = CelebrationWindow.keyWindow() else { return }

    let overlay = CelebrationOverlayView(frame: window.bounds)
    window.addSubview(overlay)

    let emitter: CAEmitterLayer
    let lifetime: TimeInterval
    switch kind {
    case .spark:
      emitter = CelebrationEmitter.spark(in: overlay.bounds)
      lifetime = 0.85
    case .confetti:
      emitter = CelebrationEmitter.confetti(in: overlay.bounds)
      lifetime = 3.8
    }

    overlay.layer.addSublayer(emitter)

    let stopBirth = kind == .spark ? 0.12 : 0.9
    DispatchQueue.main.asyncAfter(deadline: .now() + stopBirth) {
      emitter.birthRate = 0
    }
    DispatchQueue.main.asyncAfter(deadline: .now() + lifetime) {
      overlay.removeFromSuperview()
    }
  }
}
