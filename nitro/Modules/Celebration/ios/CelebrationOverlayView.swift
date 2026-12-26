internal import UIKit

/// Full-window overlay that never takes touches, so the app stays interactive.
final class CelebrationOverlayView: UIView {
  override init(frame: CGRect) {
    super.init(frame: frame)
    isUserInteractionEnabled = false
    backgroundColor = .clear
    isOpaque = false
    clipsToBounds = false
    layer.masksToBounds = false
    autoresizingMask = [.flexibleWidth, .flexibleHeight]
  }

  @available(*, unavailable)
  required init?(coder: NSCoder) {
    return nil
  }
}
