package com.margelo.nitro.app.dialog

import android.app.AlertDialog
import com.margelo.nitro.core.Promise
import com.margelo.nitroui.runtime.NitroActivity
import com.margelo.nitroui.runtime.NitroActivityInitializer
import java.lang.ref.WeakReference

object DialogModule : NitroActivityInitializer {
  internal var activity = WeakReference<NitroActivity>(null)

  override fun onCreate(activity: NitroActivity) {
    this.activity = WeakReference(activity)
  }
}

class HybridDialog : HybridDialogSpec() {
  companion object : HybridDialogSpec.Companion {
    override fun show(title: String, message: String, buttons: Array<DialogButton>): Promise<Double> {
      val promise = Promise<Double>()
      val activity = DialogModule.activity.get()
      if (activity == null || activity.isFinishing) {
        promise.resolve(-1.0)
        return promise
      }

      var settled = false
      fun settle(index: Int) {
        if (settled) return
        settled = true
        promise.resolve(index.toDouble())
      }

      val builder = AlertDialog.Builder(activity).setTitle(title)
      if (message.isNotEmpty()) builder.setMessage(message)

      // AlertDialog has three slots. Cancel takes the negative one; the last
      // remaining button is the primary action.
      val indexed = buttons.withIndex().toList()
      val cancel = indexed.firstOrNull { it.value.style == DialogButtonStyle.CANCEL }
      val others = indexed.filter { it !== cancel }
      val positive = others.lastOrNull()
      val neutral = others.dropLast(1).lastOrNull()

      if (positive != null) builder.setPositiveButton(positive.value.text) { _, _ -> settle(positive.index) }
      if (cancel != null) builder.setNegativeButton(cancel.value.text) { _, _ -> settle(cancel.index) }
      if (neutral != null) builder.setNeutralButton(neutral.value.text) { _, _ -> settle(neutral.index) }
      if (buttons.isEmpty()) builder.setPositiveButton(android.R.string.ok) { _, _ -> settle(-1) }

      builder.setOnCancelListener { settle(cancel?.index ?: -1) }
      builder.setOnDismissListener { settle(cancel?.index ?: -1) }
      builder.show()
      return promise
    }
  }
}
