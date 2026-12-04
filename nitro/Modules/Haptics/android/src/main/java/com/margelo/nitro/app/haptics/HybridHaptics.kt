package com.margelo.nitro.app.haptics

import android.os.Build
import android.view.HapticFeedbackConstants
import com.margelo.nitroui.runtime.NitroActivity
import com.margelo.nitroui.runtime.NitroActivityInitializer
import java.lang.ref.WeakReference

object HapticsModule : NitroActivityInitializer {
  private var activity = WeakReference<NitroActivity>(null)

  override fun onCreate(activity: NitroActivity) {
    this.activity = WeakReference(activity)
  }

  internal fun perform(constant: Int) {
    val view = activity.get()?.window?.decorView ?: return
    view.performHapticFeedback(constant)
  }
}

class HybridHaptics : HybridHapticsSpec() {
  companion object : HybridHapticsSpec.Companion {
    override fun impact(style: ImpactStyle) {
      val constant = when (style) {
        ImpactStyle.LIGHT -> HapticFeedbackConstants.KEYBOARD_TAP
        ImpactStyle.MEDIUM -> HapticFeedbackConstants.VIRTUAL_KEY
        ImpactStyle.HEAVY -> HapticFeedbackConstants.LONG_PRESS
      }
      HapticsModule.perform(constant)
    }

    override fun notification(type: NotificationType) {
      // CONFIRM and REJECT arrived in Android 11.
      val constant = when (type) {
        NotificationType.SUCCESS ->
          if (Build.VERSION.SDK_INT >= 30) HapticFeedbackConstants.CONFIRM else HapticFeedbackConstants.VIRTUAL_KEY
        NotificationType.WARNING -> HapticFeedbackConstants.LONG_PRESS
        NotificationType.ERROR ->
          if (Build.VERSION.SDK_INT >= 30) HapticFeedbackConstants.REJECT else HapticFeedbackConstants.LONG_PRESS
      }
      HapticsModule.perform(constant)
    }

    override fun selection() {
      HapticsModule.perform(HapticFeedbackConstants.CLOCK_TICK)
    }
  }
}
