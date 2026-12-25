internal import QuartzCore
internal import UIKit

enum CelebrationEmitter {
  static func spark(in bounds: CGRect) -> CAEmitterLayer {
    let emitter = CAEmitterLayer()
    emitter.emitterShape = .point
    emitter.emitterMode = .points
    emitter.renderMode = .additive
    emitter.emitterPosition = CGPoint(x: bounds.midX, y: bounds.midY * 0.72)
    emitter.emitterSize = CGSize(width: 1, height: 1)
    emitter.beginTime = CACurrentMediaTime()
    emitter.birthRate = 1
    emitter.seed = UInt32.random(in: 1...UInt32.max)

    let colors: [UIColor] = [
      UIColor(red: 0.82, green: 0.60, blue: 0.25, alpha: 1),
      UIColor(red: 0.55, green: 0.68, blue: 0.45, alpha: 1),
      UIColor(red: 0.98, green: 0.93, blue: 0.82, alpha: 1),
    ]
    emitter.emitterCells = colors.enumerated().map { index, color in
      sparkCell(color: color, delay: Float(index) * 0.01)
    }
    return emitter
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

  private static func sparkCell(color: UIColor, delay: Float) -> CAEmitterCell {
    let cell = CAEmitterCell()
    cell.contents = CelebrationParticleImage.disc(diameter: 7, color: color)
    cell.birthRate = 28
    cell.lifetime = 0.55
    cell.lifetimeRange = 0.12
    cell.velocity = 92
    cell.velocityRange = 36
    cell.emissionRange = .pi * 2
    cell.scale = 0.28
    cell.scaleRange = 0.12
    cell.scaleSpeed = -0.22
    cell.alphaSpeed = -1.6
    cell.spin = 2.4
    cell.spinRange = 1.6
    cell.beginTime = CFTimeInterval(delay)
    cell.duration = 0.12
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
