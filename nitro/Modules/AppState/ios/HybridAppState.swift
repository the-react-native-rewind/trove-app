internal import Foundation
internal import NitroModules
internal import UIKit

final class HybridAppState: HybridAppStateSpec {
  /// Posted by the app's scene delegate with the link under "url" in userInfo.
  static let incomingURL = Notification.Name("AppIncomingURL")
  /// Posted here with an NSMutableDictionary; the scene delegate fills in "url".
  static let initialURLRequest = Notification.Name("AppInitialURLRequest")

  private var listeners: [UUID: (AppStateStatus) -> Void] = [:]
  private var urlListeners: [UUID: (String) -> Void] = [:]
  private var observers: [any NSObjectProtocol] = []

  override init() throws {
    try super.init()
    let center = NotificationCenter.default
    observers.append(center.addObserver(forName: UIApplication.didBecomeActiveNotification, object: nil, queue: .main) { [weak self] _ in
      self?.emit(.active)
    })
    observers.append(center.addObserver(forName: UIApplication.didEnterBackgroundNotification, object: nil, queue: .main) { [weak self] _ in
      self?.emit(.background)
    })
    observers.append(center.addObserver(forName: Self.incomingURL, object: nil, queue: .main) { [weak self] note in
      guard let self, let url = note.userInfo?["url"] as? String else { return }
      for listener in Array(self.urlListeners.values) {
        listener(url)
      }
    })
  }

  deinit {
    for observer in observers {
      NotificationCenter.default.removeObserver(observer)
    }
  }

  var currentState: AppStateStatus {
    return UIApplication.shared.applicationState == .background ? .background : .active
  }

  func addOnChangedListener(listener: any Callback<AppStateStatus, Void>) throws -> AppStateSubscription {
    let id = UUID()
    listeners[id] = { state in
      try? listener.callSync(state)
    }
    return AppStateSubscription(remove: .native { [weak self] in
      self?.listeners.removeValue(forKey: id)
    })
  }

  var urlScheme: String {
    let types = Bundle.main.object(forInfoDictionaryKey: "CFBundleURLTypes") as? [[String: Any]]
    let schemes = types?.first?["CFBundleURLSchemes"] as? [String]
    return schemes?.first ?? ""
  }

  func getInitialURL() throws -> String {
    let answer = NSMutableDictionary()
    NotificationCenter.default.post(name: Self.initialURLRequest, object: answer)
    return answer["url"] as? String ?? ""
  }

  func addOnURLListener(listener: any Callback<String, Void>) throws -> AppStateSubscription {
    let id = UUID()
    urlListeners[id] = { url in
      try? listener.callSync(url)
    }
    return AppStateSubscription(remove: .native { [weak self] in
      self?.urlListeners.removeValue(forKey: id)
    })
  }

  private func emit(_ state: AppStateStatus) {
    for listener in Array(listeners.values) {
      listener(state)
    }
  }
}
