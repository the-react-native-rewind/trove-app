package com.margelo.nitro.app.billing

import com.margelo.nitro.core.Callback
import com.margelo.nitro.core.Promise

/**
 * Trove Pro is sold through the App Store only, as in the Expo app. Android
 * reports billing as unsupported and the other calls settle without a store.
 */
class HybridBilling : HybridBillingSpec() {
  override fun isSupported(): Boolean = false

  override fun configure(apiKey: String, appUserId: String?) = Unit

  override fun logIn(appUserId: String): Promise<Unit> = Promise.resolved(Unit)

  override fun logOut(): Promise<Unit> = Promise.resolved(Unit)

  override fun prices(): Promise<PlanPrices> = Promise.resolved(PlanPrices(null, null))

  override fun purchase(plan: BillingPlan, entitlement: String): Promise<PurchaseStatus> =
    Promise.rejected(UnsupportedOperationException("Trove Pro is available in the Trove iPhone app."))

  override fun restore(entitlement: String): Promise<Boolean> = Promise.resolved(false)

  override fun hasEntitlement(entitlement: String): Promise<Boolean> = Promise.resolved(false)

  override fun setOnEntitlementChange(entitlement: String, onChange: Callback<(active: Boolean) -> Unit>?) = Unit

  override fun showManageSubscriptions(): Promise<Unit> = Promise.resolved(Unit)

  companion object : HybridBillingSpec.Companion {
    override fun constructor() = HybridBilling()
  }
}
