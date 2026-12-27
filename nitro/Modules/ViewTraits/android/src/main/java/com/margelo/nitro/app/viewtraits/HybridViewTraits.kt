package com.margelo.nitro.app.viewtraits

import android.content.ComponentCallbacks
import android.content.Context
import android.content.res.Configuration
import android.graphics.Paint
import android.os.Build
import android.text.InputType
import android.view.MotionEvent
import android.view.View
import android.view.ViewConfiguration
import android.view.ViewGroup
import android.view.inputmethod.EditorInfo
import android.view.inputmethod.InputMethodManager
import android.widget.EditText
import android.widget.TextView
import com.margelo.nitro.core.Callback
import com.margelo.nitro.core.callAndForget
import com.margelo.nitro.renderer.HybridViewSpec
import com.margelo.nitro.renderer.NativeView
import com.margelo.nitroui.runtime.NitroActivity
import com.margelo.nitroui.runtime.NitroActivityInitializer
import kotlin.math.abs

object ViewTraitsModule : NitroActivityInitializer {
  internal var context: Context? = null

  override fun onCreate(activity: NitroActivity) {
    context = activity.applicationContext
  }
}

class HybridViewTraits : HybridViewTraitsSpec() {
  private var fontScaleCallbacks: ComponentCallbacks? = null

  override fun fontScale(): Double =
    ViewTraitsModule.context?.resources?.configuration?.fontScale?.toDouble() ?: 1.0

  override fun setOnFontScaleChange(onChange: Callback<(scale: Double) -> Unit>?) {
    val context = ViewTraitsModule.context ?: return
    fontScaleCallbacks?.let { context.unregisterComponentCallbacks(it) }
    fontScaleCallbacks = null
    if (onChange == null) return
    var last = fontScale()
    val callbacks = object : ComponentCallbacks {
      override fun onConfigurationChanged(newConfig: Configuration) {
        val scale = newConfig.fontScale.toDouble()
        if (scale == last) return
        last = scale
        onChange.callAndForget(scale)
      }

      @Deprecated("Required by ComponentCallbacks")
      override fun onLowMemory() = Unit
    }
    context.registerComponentCallbacks(callbacks)
    fontScaleCallbacks = callbacks
  }

  private fun native(view: HybridViewSpec): View? = (view as? NativeView)?.nativeState?.view

  /** The first EditText in `root`, searched breadth first. */
  private fun firstField(root: View?): EditText? {
    val queue = ArrayDeque<View>()
    root?.let { queue.add(it) }
    while (queue.isNotEmpty()) {
      val view = queue.removeFirst()
      if (view is EditText) return view
      if (view is ViewGroup) for (index in 0 until view.childCount) queue.add(view.getChildAt(index))
    }
    return null
  }

  override fun setTextInputTraits(
    input: HybridViewSpec,
    keyboard: KeyboardKind,
    content: ContentKind,
    capitalization: Capitalization,
    autocorrect: Boolean,
    secure: Boolean,
    returnKey: ReturnKey,
    blurOnSubmit: Boolean,
  ) {
    val edit = firstField(native(input)) ?: return
    val multiline = (edit.inputType and InputType.TYPE_TEXT_FLAG_MULTI_LINE) != 0

    var type =
      when (keyboard) {
        KeyboardKind.EMAIL -> InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS
        KeyboardKind.URL -> InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI
        KeyboardKind.NUMBER -> InputType.TYPE_CLASS_NUMBER
        KeyboardKind.DECIMAL -> InputType.TYPE_CLASS_NUMBER or InputType.TYPE_NUMBER_FLAG_DECIMAL
        KeyboardKind.PHONE -> InputType.TYPE_CLASS_PHONE
        KeyboardKind.DEFAULT -> InputType.TYPE_CLASS_TEXT
      }
    if ((type and InputType.TYPE_MASK_CLASS) == InputType.TYPE_CLASS_TEXT) {
      type =
        type or
          when (capitalization) {
            Capitalization.SENTENCES -> InputType.TYPE_TEXT_FLAG_CAP_SENTENCES
            Capitalization.WORDS -> InputType.TYPE_TEXT_FLAG_CAP_WORDS
            Capitalization.CHARACTERS -> InputType.TYPE_TEXT_FLAG_CAP_CHARACTERS
            Capitalization.NONE -> 0
          }
      type =
        type or
          if (autocorrect) InputType.TYPE_TEXT_FLAG_AUTO_CORRECT
          else InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS
      if (multiline) type = type or InputType.TYPE_TEXT_FLAG_MULTI_LINE
    }
    // Setting the same type again restarts input, which drops the composing word.
    if (edit.inputType != type) {
      // setInputType swaps the typeface for some variations.
      val typeface = edit.typeface
      edit.inputType = type
      edit.typeface = typeface
    }

    if (!multiline) {
      edit.imeOptions =
        when (returnKey) {
          ReturnKey.DONE -> EditorInfo.IME_ACTION_DONE
          ReturnKey.GO -> EditorInfo.IME_ACTION_GO
          ReturnKey.NEXT -> EditorInfo.IME_ACTION_NEXT
          ReturnKey.SEARCH -> EditorInfo.IME_ACTION_SEARCH
          ReturnKey.SEND -> EditorInfo.IME_ACTION_SEND
          ReturnKey.DEFAULT -> EditorInfo.IME_ACTION_UNSPECIFIED
        }
    }

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val hint =
        when (content) {
          ContentKind.EMAIL -> View.AUTOFILL_HINT_EMAIL_ADDRESS
          ContentKind.USERNAME -> View.AUTOFILL_HINT_USERNAME
          ContentKind.PASSWORD -> View.AUTOFILL_HINT_PASSWORD
          ContentKind.NEWPASSWORD -> "newPassword"
          ContentKind.ONETIMECODE -> "smsOTPCode"
          ContentKind.NAME -> View.AUTOFILL_HINT_NAME
          ContentKind.URL, ContentKind.NONE -> null
        }
      if (hint == null) edit.setAutofillHints() else edit.setAutofillHints(hint)
    }
    edit.setTag(BLUR_ON_SUBMIT_TAG, blurOnSubmit)
  }

  override fun setOnSubmit(input: HybridViewSpec, onSubmit: Callback<() -> Unit>?) {
    val edit = firstField(native(input)) ?: return
    if (onSubmit == null) {
      edit.setOnEditorActionListener(null)
      return
    }
    edit.setOnEditorActionListener { view, _, _ ->
      if ((view.inputType and InputType.TYPE_TEXT_FLAG_MULTI_LINE) != 0) {
        false
      } else {
        onSubmit.callAndForget()
        if (view.getTag(BLUR_ON_SUBMIT_TAG) != false) {
          view.clearFocus()
          hideKeyboard(view)
        }
        true
      }
    }
  }

  override fun setStrikethrough(label: HybridViewSpec, enabled: Boolean) {
    val text = native(label) as? TextView ?: return
    val flags = text.paintFlags
    val next = if (enabled) flags or Paint.STRIKE_THRU_TEXT_FLAG else flags and Paint.STRIKE_THRU_TEXT_FLAG.inv()
    if (next != flags) {
      text.paintFlags = next
      text.invalidate()
    }
  }

  override fun setKeyboardDismiss(scroll: HybridViewSpec, mode: KeyboardDismiss) {
    val view = native(scroll) ?: return
    if (mode == KeyboardDismiss.NONE) {
      view.setOnTouchListener(null)
      return
    }
    val slop = ViewConfiguration.get(view.context).scaledTouchSlop
    var startY = 0f
    var sawDown = false
    var dismissed = false
    // Only watches the drag; the scroll view still handles every event.
    view.setOnTouchListener { target, event ->
      when (event.actionMasked) {
        MotionEvent.ACTION_DOWN -> {
          startY = event.y
          sawDown = true
          dismissed = false
        }
        // With no ACTION_DOWN seen, a child had the touch and the scroll view
        // has just taken it over, so the drag is already under way.
        MotionEvent.ACTION_MOVE ->
          if (!dismissed && (!sawDown || abs(event.y - startY) > slop)) {
            dismissed = true
            hideKeyboard(target)
          }
        MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
          sawDown = false
          dismissed = false
        }
      }
      false
    }
  }

  // SwipeRefreshLayout has to wrap the scroll view, which the renderer owns.
  override fun setOnRefresh(scroll: HybridViewSpec, offset: Double, tint: Double, onRefresh: Callback<() -> Unit>?) = Unit

  override fun endRefreshing(scroll: HybridViewSpec) = Unit

  override fun scrollToEnd(scroll: HybridViewSpec, animated: Boolean) {
    val view = native(scroll) ?: return
    view.post {
      val content = (view as? ViewGroup)?.getChildAt(0) ?: return@post
      val end = maxOf(0, content.height - view.height + view.paddingBottom)
      if (animated && view is android.widget.ScrollView) view.smoothScrollTo(0, end) else view.scrollTo(0, end)
    }
  }

  private fun hideKeyboard(view: View) {
    val manager = view.context.getSystemService(Context.INPUT_METHOD_SERVICE) as? InputMethodManager
    manager?.hideSoftInputFromWindow(view.windowToken, 0)
    view.rootView?.findFocus()?.clearFocus()
  }

  companion object : HybridViewTraitsSpec.Companion {
    private const val BLUR_ON_SUBMIT_TAG = 0x7f0b7001

    override fun constructor() = HybridViewTraits()
  }
}
