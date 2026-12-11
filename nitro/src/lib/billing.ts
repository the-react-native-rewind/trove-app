// Trove Pro billing through RevenueCat, via the app-local Billing module
// (Modules/Billing, which wraps purchases-ios). Same behaviour as the Expo
// app's billing.native.ts:
//
// - Configured once with the public iOS SDK key (EXPO_PUBLIC_REVENUECAT_IOS_KEY,
//   safe to ship in the app).
// - Logged in with the Supabase user id, so RevenueCat's app_user_id is a
//   profiles.id and the revenuecat-webhook edge function can mirror the "pro"
//   entitlement into profiles.is_pro.
// - Offering "default" holds $rc_annual (trove_pro_annual) and $rc_monthly
//   (trove_pro_monthly), both with a 14-day free trial set in App Store Connect.
//
// Without the key (local builds) or on Android, billing is unavailable and
// the paywall explains that Pro is sold in the iPhone app.
import { Billing } from 'app-billing'

import { env } from '@/env.generated'
import { openURL } from '@/platform/linking'

import type { PlanPrice, ProPlan, PurchaseOutcome } from './billing.types'

export type { PlanPrice, ProPlan, PurchaseOutcome } from './billing.types'

const ENTITLEMENT = 'pro'
const IOS_KEY = env.EXPO_PUBLIC_REVENUECAT_IOS_KEY ?? ''

const billing = new Billing()

/** True when this build can sell Trove Pro through the App Store. */
export const billingAvailable = billing.isSupported() && IOS_KEY.length > 0

let configured = false
let currentUser: string | null = null

function ensureConfigured(): boolean {
  if (!billingAvailable) return false
  if (!configured) {
    billing.configure(IOS_KEY, currentUser ?? undefined)
    configured = true
  }
  return true
}

export async function identifyBillingUser(userId: string | null): Promise<void> {
  if (!billingAvailable) return
  if (!configured) {
    currentUser = userId
    ensureConfigured()
    return
  }
  if (userId === currentUser) return
  try {
    if (userId) await billing.logIn(userId)
    else await billing.logOut()
  } catch {
    // Network blips: RevenueCat retries on the next call.
  }
  currentUser = userId
}

export async function getPlanPrices(): Promise<Partial<Record<ProPlan, PlanPrice>>> {
  if (!ensureConfigured()) return {}
  const prices = await billing.prices()
  const out: Partial<Record<ProPlan, PlanPrice>> = {}
  if (prices.annual) out.annual = { priceString: prices.annual }
  if (prices.monthly) out.monthly = { priceString: prices.monthly }
  return out
}

export async function purchasePlan(plan: ProPlan): Promise<PurchaseOutcome> {
  if (!ensureConfigured()) throw new Error('Trove Pro is available in the Trove iPhone app.')
  return { status: await billing.purchase(plan, ENTITLEMENT) }
}

/** Returns whether the restored purchases include an active Trove Pro. */
export async function restorePurchases(): Promise<boolean> {
  if (!ensureConfigured()) return false
  return billing.restore(ENTITLEMENT)
}

export async function hasActiveEntitlement(): Promise<boolean> {
  if (!ensureConfigured()) return false
  try {
    return await billing.hasEntitlement(ENTITLEMENT)
  } catch {
    return false
  }
}

// RevenueCat has one customer info listener in the module, shared here.
const entitlementListeners = new Set<(active: boolean) => void>()

export function onEntitlementChange(cb: (active: boolean) => void): () => void {
  if (!ensureConfigured()) return () => {}
  entitlementListeners.add(cb)
  if (entitlementListeners.size === 1) {
    billing.setOnEntitlementChange(ENTITLEMENT, (active) => {
      entitlementListeners.forEach((listener) => listener(active))
    })
  }
  return () => {
    entitlementListeners.delete(cb)
    if (entitlementListeners.size === 0) billing.setOnEntitlementChange(ENTITLEMENT, undefined)
  }
}

export async function openManageSubscriptions(): Promise<void> {
  try {
    if (ensureConfigured()) {
      await billing.showManageSubscriptions()
      return
    }
  } catch {
    // Fall through to the App Store page.
  }
  await openURL('https://apps.apple.com/account/subscriptions')
}
