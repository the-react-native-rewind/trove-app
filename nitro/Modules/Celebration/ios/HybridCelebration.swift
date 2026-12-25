internal import NitroModules
internal import UIKit

final class HybridCelebration: HybridCelebrationSpec {
  static func playActionSpark() throws {
    DispatchQueue.main.async {
      CelebrationOverlay.play(.spark)
    }
  }

  static func playConfetti() throws {
    DispatchQueue.main.async {
      CelebrationOverlay.play(.confetti)
    }
  }
}
