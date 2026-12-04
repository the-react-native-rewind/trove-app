package com.margelo.nitro.app.appstate

import android.app.Activity
import android.app.Application
import android.os.Bundle
import com.margelo.nitro.core.Callback
import com.margelo.nitro.core.callAndForget
import com.margelo.nitroui.runtime.NitroActivity
import com.margelo.nitroui.runtime.NitroActivityInitializer

/** Tracks started activities for the whole process, starting with the first NitroActivity. */
object AppStateModule : NitroActivityInitializer, Application.ActivityLifecycleCallbacks {
  private var registered = false
  private var startedActivities = 0
  internal val observers = mutableSetOf<(AppStateStatus) -> Unit>()

  internal val status: AppStateStatus
    get() = if (startedActivities > 0) AppStateStatus.ACTIVE else AppStateStatus.BACKGROUND

  override fun onCreate(activity: NitroActivity) {
    if (registered) return
    registered = true
    activity.application.registerActivityLifecycleCallbacks(this)
  }

  override fun onActivityStarted(activity: Activity) {
    startedActivities += 1
    if (startedActivities == 1) emit()
  }

  override fun onActivityStopped(activity: Activity) {
    startedActivities = maxOf(0, startedActivities - 1)
    if (startedActivities == 0) emit()
  }

  private fun emit() {
    val current = status
    for (observer in observers.toList()) observer(current)
  }

  override fun onActivityCreated(activity: Activity, savedInstanceState: Bundle?) = Unit
  override fun onActivityResumed(activity: Activity) = Unit
  override fun onActivityPaused(activity: Activity) = Unit
  override fun onActivitySaveInstanceState(activity: Activity, outState: Bundle) = Unit
  override fun onActivityDestroyed(activity: Activity) = Unit
}

class HybridAppState : HybridAppStateSpec() {
  override val currentState: AppStateStatus
    get() = AppStateModule.status

  override fun addOnChangedListener(listener: Callback<(AppStateStatus) -> Unit>): AppStateSubscription {
    val observer: (AppStateStatus) -> Unit = { state -> listener.callAndForget(state) }
    AppStateModule.observers.add(observer)
    val remove: Callback<() -> Unit> =
      Callback.native {
        AppStateModule.observers.remove(observer)
        Unit
      }
    return AppStateSubscription(remove)
  }

  companion object : HybridAppStateSpec.Companion {
    override fun constructor() = HybridAppState()
  }
}
