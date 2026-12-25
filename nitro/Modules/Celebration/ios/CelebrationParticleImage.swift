internal import UIKit

enum CelebrationParticleImage {
  /// A small filled disc used as the emitter cell contents.
  static func disc(diameter: CGFloat, color: UIColor) -> CGImage? {
    let size = CGSize(width: diameter, height: diameter)
    let renderer = UIGraphicsImageRenderer(size: size)
    let image = renderer.image { context in
      color.setFill()
      context.cgContext.fillEllipse(in: CGRect(origin: .zero, size: size))
    }
    return image.cgImage
  }

  /// A short rounded flake for confetti.
  static func flake(size: CGSize, color: UIColor) -> CGImage? {
    let renderer = UIGraphicsImageRenderer(size: size)
    let image = renderer.image { _ in
      color.setFill()
      let rect = CGRect(origin: .zero, size: size)
      UIBezierPath(roundedRect: rect, cornerRadius: min(size.width, size.height) / 3).fill()
    }
    return image.cgImage
  }
}
