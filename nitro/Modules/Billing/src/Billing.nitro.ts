import { Android, iOS, type HybridObject } from 'nitro-core'

export * from '#nitro/Billing'

export type BillingPlan = 'annual' | 'monthly'

export type PurchaseStatus = 'purchased' | 'cancelled' | 'pending'

/** Localised store prices, such as "$79.99" or "79,99 €". */
export interface PlanPrices {
  annual?: string
  monthly?: string
}

/**
 * In-app purchases through RevenueCat (purchases-ios). Covers what Trove Pro
 * needs: the current offering's annual and monthly packages, one entitlement,
 * restore, and the system's subscription management sheet.
 *
 * Android has no store wired up, as in the Expo app: `isSupported()` is false
 * there and the other calls do nothing.
 */
@iOS({ language: 'swift', implementation: { className: 'HybridBilling' } })
@Android({ language: 'kotlin', implementation: { className: 'HybridBilling' } })
export declare class Billing extends HybridObject {
  public constructor()

  /** Whether this platform can sell through the store. */
  isSupported(): boolean

  /** Sets up RevenueCat once. Without `appUserId` the customer is anonymous. */
  configure(apiKey: string, appUserId?: string): void

  logIn(appUserId: string): Promise<void>

  /** Logs out unless the customer is already anonymous. */
  logOut(): Promise<void>

  /** Store prices of the current offering's packages. */
  prices(): Promise<PlanPrices>

  /**
   * Buys a package of the current offering. `purchased` means `entitlement`
   * is active afterwards. Rejects when the store has no such package.
   */
  purchase(plan: BillingPlan, entitlement: string): Promise<PurchaseStatus>

  /** Restores earlier purchases. Resolves whether `entitlement` is active. */
  restore(entitlement: string): Promise<boolean>

  /** Whether `entitlement` is active right now. */
  hasEntitlement(entitlement: string): Promise<boolean>

  /** Called whenever RevenueCat's customer info changes. */
  setOnEntitlementChange(entitlement: string, onChange?: (active: boolean) => void): void

  /** Shows the system's manage subscriptions sheet. */
  showManageSubscriptions(): Promise<void>
}
