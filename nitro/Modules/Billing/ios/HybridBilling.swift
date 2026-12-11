internal import Foundation
internal import NitroModules
internal import RevenueCat
internal import UIKit

/// Forwards RevenueCat's customer info updates. RevenueCat holds its delegate
/// weakly, so the hybrid object keeps this one alive.
private final class CustomerInfoForwarder: NSObject, PurchasesDelegate {
  var onUpdate: ((CustomerInfo) -> Void)?

  func purchases(_ purchases: Purchases, receivedUpdated customerInfo: CustomerInfo) {
    onUpdate?(customerInfo)
  }
}

private func isActive(_ info: CustomerInfo, _ entitlement: String) -> Bool {
  return info.entitlements.active[entitlement] != nil
}

private func errorCode(_ error: any Error) -> ErrorCode? {
  if let code = error as? ErrorCode { return code }
  let nsError = error as NSError
  guard nsError.domain == ErrorCode.errorDomain else { return nil }
  return ErrorCode(rawValue: nsError.code)
}

final class HybridBilling: HybridBillingSpec {
  private let forwarder = CustomerInfoForwarder()

  func isSupported() throws -> Bool {
    return true
  }

  func configure(apiKey: String, appUserId: String?) throws {
    guard !Purchases.isConfigured else { return }
    #if DEBUG
    Purchases.logLevel = .warn
    #endif
    Purchases.configure(withAPIKey: apiKey, appUserID: appUserId)
    Purchases.shared.delegate = forwarder
  }

  func logIn(appUserId: String) throws -> any Promise<Void> {
    let promise: any Promise<Void> = .pending()
    return Self.run(promise) {
      _ = try await Purchases.shared.logIn(appUserId)
    }
  }

  func logOut() throws -> any Promise<Void> {
    let promise: any Promise<Void> = .pending()
    return Self.run(promise) {
      if !Purchases.shared.isAnonymous {
        _ = try await Purchases.shared.logOut()
      }
    }
  }

  func prices() throws -> any Promise<PlanPrices> {
    let promise: any Promise<PlanPrices> = .pending()
    return Self.run(promise) {
      let offering = try await Self.currentOffering()
      return PlanPrices(
        annual: offering?.annual?.storeProduct.localizedPriceString,
        monthly: offering?.monthly?.storeProduct.localizedPriceString
      )
    }
  }

  func purchase(plan: BillingPlan, entitlement: String) throws -> any Promise<PurchaseStatus> {
    let promise: any Promise<PurchaseStatus> = .pending()
    return Self.run(promise) {
      let offering = try await Self.currentOffering()
      let package: Package?
      switch plan {
      case .annual: package = offering?.annual
      case .monthly: package = offering?.monthly
      }
      guard let package else {
        throw RuntimeError("The App Store isn’t answering right now. Try again in a moment.")
      }
      do {
        let result = try await Purchases.shared.purchase(package: package)
        if result.userCancelled { return .cancelled }
        return isActive(result.customerInfo, entitlement) ? .purchased : .pending
      } catch {
        switch errorCode(error) {
        case .purchaseCancelledError: return .cancelled
        case .paymentPendingError: return .pending
        default: throw error
        }
      }
    }
  }

  func restore(entitlement: String) throws -> any Promise<Bool> {
    let promise: any Promise<Bool> = .pending()
    return Self.run(promise) {
      let info = try await Purchases.shared.restorePurchases()
      return isActive(info, entitlement)
    }
  }

  func hasEntitlement(entitlement: String) throws -> any Promise<Bool> {
    let promise: any Promise<Bool> = .pending()
    return Self.run(promise) {
      let info = try await Purchases.shared.customerInfo()
      return isActive(info, entitlement)
    }
  }

  func setOnEntitlementChange(entitlement: String, onChange: (any Callback<(Bool), Void>)?) throws {
    guard let onChange else {
      forwarder.onUpdate = nil
      return
    }
    forwarder.onUpdate = { info in
      let active = isActive(info, entitlement)
      DispatchQueue.main.async {
        try? onChange.callSync(active)
      }
    }
  }

  func showManageSubscriptions() throws -> any Promise<Void> {
    let promise: any Promise<Void> = .pending()
    return Self.run(promise) {
      do {
        try await Purchases.shared.showManageSubscriptions()
      } catch {
        // Fall back to the App Store's subscriptions page.
        guard let url = URL(string: "https://apps.apple.com/account/subscriptions") else { return }
        await UIApplication.shared.open(url)
      }
    }
  }

  /// The "default" offering when no current one is set, as in the Expo app.
  private static func currentOffering() async throws -> Offering? {
    let offerings = try await Purchases.shared.offerings()
    return offerings.current ?? offerings.all["default"]
  }

  /// Runs RevenueCat's async calls on the main actor and settles a promise.
  private static func run<T>(_ promise: any Promise<T>, _ body: @escaping @MainActor () async throws -> T) -> any Promise<T> {
    guard Purchases.isConfigured else {
      promise.reject(error: RuntimeError("Billing is not configured."))
      return promise
    }
    Task { @MainActor in
      do {
        promise.resolve(result: try await body())
      } catch {
        promise.reject(error: error)
      }
    }
    return promise
  }
}
