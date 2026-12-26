internal import QuartzCore
internal import UIKit

enum CelebrationEmitter {
  /// Punchy full-page burst used when an action is ticked off.
  static func spark(in bounds: CGRect) -> [CAEmitterLayer] {
    let colors: [UIColor] = [
      UIColor(red: 0.82, green: 0.60, blue: 0.25, alpha: 1),
      UIColor(red: 0.55, green: 0.68, blue: 0.45, alpha: 1),
      UIColor(red: 0.98, green: 0.93, blue: 0.82, alpha: 1),
      UIColor(red: 0.30, green: 0.39, blue: 0.27, alpha: 1),
      UIColor(red: 0.75, green: 0.29, blue: 0.24, alpha: 1),
    ]
    let origins: [CGPoint] = [
      CGPoint(x: bounds.midX, y: bounds.midY),
      CGPoint(x: bounds.width * 0.18, y: bounds.height * 0.22),
      CGPoint(x: bounds.width * 0.82, y: bounds.height * 0.22),
      CGPoint(x: bounds.width * 0.18, y: bounds.height * 0.78),
      CGPoint(x: bounds.width * 0.82, y: bounds.height * 0.78),
      CGPoint(x: bounds.midX, y: bounds.height * 0.18),
      CGPoint(x: bounds.midX, y: bounds.height * 0.82),
    ]
    return origins.enumerated().map { index, origin in
      burst(at: origin, in: bounds, colors: colors, delay: Float(index) * 0.012)
    }
  }

  static func confetti(in bounds: CGRect) -> CAEmitterLayer {
    let emitter = CAEmitterLayer()
    emitter.emitterShape = .line
    emitter.emitterMode = .surface
    emitter.renderMode = .unordered
    emitter.emitterPosition = CGPoint(x: bounds.midX, y: -8)
    emitter.emitterSize = CGSize(width: bounds.width, height: 1)
    emitter.beginTime = CACurrentMediaTime()
    emitter.birthRate = 1
    emitter.seed = UInt32.random(in: 1...UInt32.max)

    let palette: [UIColor] = [
      UIColor(red: 0.30, green: 0.39, blue: 0.27, alpha: 1),
      UIColor(red: 0.82, green: 0.60, blue: 0.25, alpha: 1),
      UIColor(red: 0.75, green: 0.29, blue: 0.24, alpha: 1),
      UIColor(red: 0.55, green: 0.68, blue: 0.45, alpha: 1),
      UIColor(red: 0.95, green: 0.90, blue: 0.78, alpha: 1),
    ]
    emitter.emitterCells = palette.map { confettiCell(color: $0) }
    return emitter
  }

  private static func burst(
    at origin: CGPoint,
    in bounds: CGRect,
    colors: [UIColor],
    delay: Float
  ) -> CAEmitterLayer {
    let emitter = CAEmitterLayer()
    emitter.frame = bounds
    emitter.emitterShape = .point
    emitter.emitterMode = .points
    emitter.renderMode = .unordered
    emitter.emitterPosition = origin
    emitter.emitterSize = CGSize(width: 1, height: 1)
    emitter.beginTime = CACurrentMediaTime()
    emitter.birthRate = 1
    emitter.seed = UInt32.random(in: 1...UInt32.max)
    emitter.masksToBounds = false

    var cells: [CAEmitterCell] = colors.enumerated().map { index, color in
      sparkCell(color: color, delay: delay + Float(index) * 0.004)
    }
    cells.append(contentsOf: colors.prefix(3).enumerated().map { index, color in
      flakeCell(color: color, delay: delay + Float(index) * 0.006)
    })
    emitter.emitterCells = cells
    return emitter
  }

  private static func sparkCell(color: UIColor, delay: Float) -> CAEmitterCell {
    let cell = CAEmitterCell()
    cell.contents = CelebrationParticleImage.disc(diameter: 9, color: color)
    cell.birthRate = 22
    cell.lifetime = 1.15
    cell.lifetimeRange = 0.18
    cell.velocity = 460
    cell.velocityRange = 180
    cell.emissionRange = .pi * 2
    cell.scale = 0.42
    cell.scaleRange = 0.16
    cell.scaleSpeed = -0.18
    cell.alphaSpeed = -0.85
    cell.spin = 3.2
    cell.spinRange = 2.2
    cell.yAcceleration = 80
    cell.beginTime = CFTimeInterval(delay)
    cell.duration = 0.16
    return cell
  }

  private static func flakeCell(color: UIColor, delay: Float) -> CAEmitterCell {
    let cell = CAEmitterCell()
    cell.contents = CelebrationParticleImage.flake(size: CGSize(width: 8, height: 12), color: color)
    cell.birthRate = 10
    cell.lifetime = 1.2
    cell.lifetimeRange = 0.16
    cell.velocity = 380
    cell.velocityRange = 140
    cell.emissionRange = .pi * 2
    cell.scale = 0.7
    cell.scaleRange = 0.22
    cell.spin = 4.4
    cell.spinRange = 2.8
    cell.yAcceleration = 120
    cell.alphaSpeed = -0.8
    cell.beginTime = CFTimeInterval(delay)
    cell.duration = 0.16
    return cell
  }

  private static func confettiCell(color: UIColor) -> CAEmitterCell {
    let cell = CAEmitterCell()
    cell.contents = CelebrationParticleImage.flake(size: CGSize(width: 8, height: 12), color: color)
    cell.birthRate = 14
    cell.lifetime = 3.4
    cell.lifetimeRange = 0.6
    cell.velocity = 180
    cell.velocityRange = 70
    cell.yAcceleration = 140
    cell.emissionLongitude = .pi
    cell.emissionRange = .pi / 5
    cell.scale = 0.55
    cell.scaleRange = 0.25
    cell.spin = 3.2
    cell.spinRange = 2.4
    cell.alphaSpeed = -0.22
    cell.duration = 0.85
    return cell
  }
}
