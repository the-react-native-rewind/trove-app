internal import Foundation
internal import NitroModules
internal import UIKit

final class HybridAppState: HybridAppStateSpec {
  private var listeners: [UUID: (AppStateStatus) -> Void] = [:]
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

  private func emit(_ state: AppStateStatus) {
    for listener in Array(listeners.values) {
      listener(state)
    }
  }
}
