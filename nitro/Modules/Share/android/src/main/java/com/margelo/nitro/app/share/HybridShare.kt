package com.margelo.nitro.app.share

import android.content.Intent
import com.margelo.nitro.core.Promise
import com.margelo.nitroui.runtime.NitroActivity
import com.margelo.nitroui.runtime.NitroActivityInitializer
import java.lang.ref.WeakReference

object ShareModule : NitroActivityInitializer {
  internal var activity = WeakReference<NitroActivity>(null)

  override fun onCreate(activity: NitroActivity) {
    this.activity = WeakReference(activity)
  }
}

class HybridShare : HybridShareSpec() {
  companion object : HybridShareSpec.Companion {
    override fun shareText(text: String, title: String): Promise<Unit> {
      val activity = ShareModule.activity.get()
        ?: return Promise.rejected(IllegalStateException("No Activity is available to share from."))
      val send = Intent(Intent.ACTION_SEND).apply {
        type = "text/plain"
        putExtra(Intent.EXTRA_TEXT, text)
        if (title.isNotEmpty()) putExtra(Intent.EXTRA_TITLE, title)
      }
      return try {
        activity.startActivity(Intent.createChooser(send, title.ifEmpty { null }))
        Promise.resolved(Unit)
      } catch (error: Exception) {
        Promise.rejected(error)
      }
    }
  }
}
