package com.margelo.nitro.app.clipboard

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import com.margelo.nitroui.runtime.NitroActivity
import com.margelo.nitroui.runtime.NitroActivityInitializer

object ClipboardModule : NitroActivityInitializer {
  internal var context: Context? = null

  override fun onCreate(activity: NitroActivity) {
    context = activity.applicationContext
  }

  internal val manager: ClipboardManager?
    get() = context?.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager
}

class HybridClipboard : HybridClipboardSpec() {
  companion object : HybridClipboardSpec.Companion {
    override fun setString(text: String) {
      ClipboardModule.manager?.setPrimaryClip(ClipData.newPlainText("", text))
    }

    override fun getString(): String {
      val clip = ClipboardModule.manager?.primaryClip ?: return ""
      if (clip.itemCount == 0) return ""
      val context = ClipboardModule.context ?: return ""
      return clip.getItemAt(0).coerceToText(context)?.toString() ?: ""
    }
  }
}
