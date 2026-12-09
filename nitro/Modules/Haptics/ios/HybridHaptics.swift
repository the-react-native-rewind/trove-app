internal import NitroModules
internal import UIKit

final class HybridHaptics: HybridHapticsSpec {
  static func impact(style: ImpactStyle) throws {
    let feedbackStyle: UIImpactFeedbackGenerator.FeedbackStyle
    switch style {
    case .light: feedbackStyle = .light
    case .medium: feedbackStyle = .medium
    case .heavy: feedbackStyle = .heavy
    }
    UIImpactFeedbackGenerator(style: feedbackStyle).impactOccurred()
  }

  static func notification(type: NotificationType) throws {
    let feedbackType: UINotificationFeedbackGenerator.FeedbackType
    switch type {
    case .success: feedbackType = .success
    case .warning: feedbackType = .warning
    case .error: feedbackType = .error
    }
    UINotificationFeedbackGenerator().notificationOccurred(feedbackType)
  }

  static func selection() throws {
    UISelectionFeedbackGenerator().selectionChanged()
  }
}
