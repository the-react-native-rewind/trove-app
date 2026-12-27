internal import Foundation
internal import NitroModules
internal import NitroUIRenderer
internal import ObjectiveC
internal import UIKit

/// UITextField and UITextView share these properties but no settable protocol.
private protocol TraitTarget: UIView {
  var keyboardType: UIKeyboardType { get set }
  var textContentType: UITextContentType! { get set }
  var autocapitalizationType: UITextAutocapitalizationType { get set }
  var autocorrectionType: UITextAutocorrectionType { get set }
  var spellCheckingType: UITextSpellCheckingType { get set }
  var isSecureTextEntry: Bool { get set }
  var returnKeyType: UIReturnKeyType { get set }
}
extension UITextField: TraitTarget {}
extension UITextView: TraitTarget {}

/// Stands in front of a text field's own delegate to answer the return key,
/// and passes on the calls the renderer's field relies on.
private final class ReturnKeyDelegate: NSObject, UITextFieldDelegate {
  weak var inner: (any UITextFieldDelegate)?
  var onSubmit: (() -> Void)?
  var blurOnSubmit = true

  func textField(_ textField: UITextField, shouldChangeCharactersIn range: NSRange, replacementString string: String) -> Bool {
    return inner?.textField?(textField, shouldChangeCharactersIn: range, replacementString: string) ?? true
  }

  func textFieldDidChangeSelection(_ textField: UITextField) {
    inner?.textFieldDidChangeSelection?(textField)
  }

  func textFieldShouldReturn(_ textField: UITextField) -> Bool {
    onSubmit?()
    if blurOnSubmit {
      textField.resignFirstResponder()
    }
    return false
  }
}

/// A refresh control whose spinner can sit lower than the top of the scroll
/// view, below a header drawn over the list (React Native's
/// `progressViewOffset` does the same).
private final class OffsetRefreshControl: UIRefreshControl {
  var offset: CGFloat = 0 {
    didSet { setNeedsLayout() }
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    guard offset != 0, let scrollView = superview, let container = scrollView.superview else { return }
    // The offset is measured from the scroll view's parent, so convert it, and
    // apply it to the frame UIKit has just laid out rather than adding it twice.
    let converted = convert(CGPoint(x: 0, y: offset), from: container)
    frame = frame.offsetBy(dx: 0, dy: converted.y)
  }
}

private var returnKeyDelegateKey: UInt8 = 0
private let refreshActionIdentifier = UIAction.Identifier("app.viewtraits.refresh")

/// The multipliers React Native applies for each text size setting, so text
/// comes out at the same size as in the React Native app.
private func textSizeMultiplier(for category: UIContentSizeCategory) -> Double {
  switch category {
  case .extraSmall: return 0.823
  case .small: return 0.882
  case .medium: return 0.941
  case .extraLarge: return 1.118
  case .extraExtraLarge: return 1.235
  case .extraExtraExtraLarge: return 1.353
  case .accessibilityMedium: return 1.786
  case .accessibilityLarge: return 2.143
  case .accessibilityExtraLarge: return 2.643
  case .accessibilityExtraExtraLarge: return 3.143
  case .accessibilityExtraExtraExtraLarge: return 3.571
  default: return 1
  }
}

final class HybridViewTraits: HybridViewTraitsSpec {
  private var fontScaleObserver: (any NSObjectProtocol)?

  deinit {
    if let fontScaleObserver {
      NotificationCenter.default.removeObserver(fontScaleObserver)
    }
  }

  func fontScale() throws -> Double {
    return textSizeMultiplier(for: UIApplication.shared.preferredContentSizeCategory)
  }

  func setOnFontScaleChange(onChange: (any Callback<(Double), Void>)?) throws {
    if let fontScaleObserver {
      NotificationCenter.default.removeObserver(fontScaleObserver)
      self.fontScaleObserver = nil
    }
    guard let onChange else { return }
    fontScaleObserver = NotificationCenter.default.addObserver(
      forName: UIContentSizeCategory.didChangeNotification,
      object: nil,
      queue: .main
    ) { _ in
      try? onChange.callSync(textSizeMultiplier(for: UIApplication.shared.preferredContentSizeCategory))
    }
  }

  func setTextInputTraits(
    input: any HybridViewSpec,
    keyboard: KeyboardKind,
    content: ContentKind,
    capitalization: Capitalization,
    autocorrect: Bool,
    secure: Bool,
    returnKey: ReturnKey,
    blurOnSubmit: Bool
  ) throws {
    guard let target = Self.firstField(in: input.view) else { return }

    switch keyboard {
    case .default: target.keyboardType = .default
    case .email: target.keyboardType = .emailAddress
    case .number: target.keyboardType = .numberPad
    case .decimal: target.keyboardType = .decimalPad
    case .phone: target.keyboardType = .phonePad
    case .url: target.keyboardType = .URL
    }

    switch content {
    case .none: target.textContentType = nil
    case .email: target.textContentType = .emailAddress
    case .username: target.textContentType = .username
    case .password: target.textContentType = .password
    case .newpassword: target.textContentType = .newPassword
    case .onetimecode: target.textContentType = .oneTimeCode
    case .name: target.textContentType = .name
    case .url: target.textContentType = .URL
    }

    switch capitalization {
    case .none: target.autocapitalizationType = .none
    case .sentences: target.autocapitalizationType = .sentences
    case .words: target.autocapitalizationType = .words
    case .characters: target.autocapitalizationType = .allCharacters
    }

    target.autocorrectionType = autocorrect ? .default : .no
    target.spellCheckingType = autocorrect ? .default : .no
    if target.isSecureTextEntry != secure {
      target.isSecureTextEntry = secure
    }

    switch returnKey {
    case .default: target.returnKeyType = .default
    case .done: target.returnKeyType = .done
    case .go: target.returnKeyType = .go
    case .next: target.returnKeyType = .next
    case .search: target.returnKeyType = .search
    case .send: target.returnKeyType = .send
    }

    if let field = target as? UITextField {
      returnKeyDelegate(for: field).blurOnSubmit = blurOnSubmit
    }
    if target.isFirstResponder {
      target.reloadInputViews()
    }
  }

  func setOnSubmit(input: any HybridViewSpec, onSubmit: (any Callback<(), Void>)?) throws {
    guard let field = Self.firstField(in: input.view) as? UITextField else { return }
    let delegate = returnKeyDelegate(for: field)
    if let onSubmit {
      delegate.onSubmit = { try? onSubmit.callSync() }
    } else {
      delegate.onSubmit = nil
    }
  }

  /// The first text field or text view in `root`, searched breadth first.
  private static func firstField(in root: UIView) -> (any TraitTarget)? {
    var queue: [UIView] = [root]
    while !queue.isEmpty {
      let view = queue.removeFirst()
      if let field = view as? any TraitTarget { return field }
      queue.append(contentsOf: view.subviews)
    }
    return nil
  }

  func setStrikethrough(label: any HybridViewSpec, enabled: Bool) throws {
    let native: UIView = label.view
    guard let label = native as? UILabel, let current = label.attributedText, current.length > 0 else { return }
    let range = NSRange(location: 0, length: current.length)
    let struck = current.attribute(.strikethroughStyle, at: 0, effectiveRange: nil) != nil
    guard struck != enabled else { return }
    let next = NSMutableAttributedString(attributedString: current)
    if enabled {
      next.addAttribute(.strikethroughStyle, value: NSUnderlineStyle.single.rawValue, range: range)
    } else {
      next.removeAttribute(.strikethroughStyle, range: range)
    }
    label.attributedText = next
  }

  func setKeyboardDismiss(scroll: any HybridViewSpec, mode: KeyboardDismiss) throws {
    let native: UIView = scroll.view
    guard let scrollView = native as? UIScrollView else { return }
    switch mode {
    case .none: scrollView.keyboardDismissMode = .none
    case .ondrag: scrollView.keyboardDismissMode = .onDrag
    case .interactive: scrollView.keyboardDismissMode = .interactive
    }
  }

  func setOnRefresh(scroll: any HybridViewSpec, offset: Double, tint: Double, onRefresh: (any Callback<(), Void>)?) throws {
    // UIRefreshControl throws under the Mac idiom, and a Mac has no pull gesture.
    #if !targetEnvironment(macCatalyst)
    let native: UIView = scroll.view
    guard let scrollView = native as? UIScrollView else { return }
    guard let onRefresh else {
      scrollView.refreshControl = nil
      return
    }
    let control = (scrollView.refreshControl as? OffsetRefreshControl) ?? OffsetRefreshControl()
    control.offset = CGFloat(offset)
    if let rgba = UInt32(exactly: tint), rgba != 0 {
      control.tintColor = UIColor(
        red: CGFloat((rgba >> 24) & 0xff) / 255,
        green: CGFloat((rgba >> 16) & 0xff) / 255,
        blue: CGFloat((rgba >> 8) & 0xff) / 255,
        alpha: CGFloat(rgba & 0xff) / 255
      )
    }
    control.removeAction(identifiedBy: refreshActionIdentifier, for: .valueChanged)
    control.addAction(UIAction(identifier: refreshActionIdentifier) { _ in
      try? onRefresh.callSync()
    }, for: .valueChanged)
    if scrollView.refreshControl !== control {
      scrollView.refreshControl = control
    }
    scrollView.alwaysBounceVertical = true
    #endif
  }

  func endRefreshing(scroll: any HybridViewSpec) throws {
    #if !targetEnvironment(macCatalyst)
    let native: UIView = scroll.view
    (native as? UIScrollView)?.refreshControl?.endRefreshing()
    #endif
  }

  func scrollToEnd(scroll: any HybridViewSpec, animated: Bool) throws {
    let native: UIView = scroll.view
    guard let scrollView = native as? UIScrollView else { return }
    scrollView.layoutIfNeeded()
    let inset = scrollView.adjustedContentInset
    let end = scrollView.contentSize.height - scrollView.bounds.height + inset.bottom
    scrollView.setContentOffset(CGPoint(x: scrollView.contentOffset.x, y: max(-inset.top, end)), animated: animated)
  }

  private func returnKeyDelegate(for field: UITextField) -> ReturnKeyDelegate {
    if let existing = objc_getAssociatedObject(field, &returnKeyDelegateKey) as? ReturnKeyDelegate {
      return existing
    }
    let delegate = ReturnKeyDelegate()
    delegate.inner = field.delegate
    objc_setAssociatedObject(field, &returnKeyDelegateKey, delegate, .OBJC_ASSOCIATION_RETAIN_NONATOMIC)
    field.delegate = delegate
    return delegate
  }
}
