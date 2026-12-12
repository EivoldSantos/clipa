package expo.modules.sharebubble

import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.provider.Settings
import androidx.core.content.ContextCompat
import androidx.core.os.bundleOf
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.lang.ref.WeakReference

class ShareBubbleModule : Module() {
  companion object {
    // Static so ShareReceiverActivity and BubbleService can hand data over even before JS is running.
    @Volatile var pendingSharedText: String? = null
    @Volatile var pendingBubbleTap = false
    private var instance: WeakReference<ShareBubbleModule>? = null
    private val observing = mutableSetOf<String>()

    private fun emit(event: String, body: Bundle = Bundle()): Boolean {
      val module = instance?.get() ?: return false
      if (event !in observing) return false
      module.sendEvent(event, body)
      return true
    }

    fun deliverSharedText(text: String) {
      if (!emit("onSharedText", bundleOf("text" to text))) pendingSharedText = text
    }

    // Always leave the flag: if the app is in background, JS consumes it when it becomes active.
    fun deliverBubbleTap() {
      pendingBubbleTap = true
      emit("onBubbleTap")
    }
  }

  private val context get() = requireNotNull(appContext.reactContext) { "React context not ready" }

  override fun definition() = ModuleDefinition {
    Name("ShareBubble")
    Events("onSharedText", "onBubbleTap")

    OnCreate { instance = WeakReference(this@ShareBubbleModule) }
    OnStartObserving("onSharedText") { observing.add("onSharedText") }
    OnStopObserving("onSharedText") { observing.remove("onSharedText") }
    OnStartObserving("onBubbleTap") { observing.add("onBubbleTap") }
    OnStopObserving("onBubbleTap") { observing.remove("onBubbleTap") }

    Function("consumeSharedText") { pendingSharedText.also { pendingSharedText = null } }
    Function("consumeBubbleTap") { pendingBubbleTap.also { pendingBubbleTap = false } }

    Function("canDrawOverlays") { Settings.canDrawOverlays(context) }
    Function("openOverlaySettings") {
      context.startActivity(
        Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:${context.packageName}"))
          .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      )
    }

    Function("isBubbleRunning") { BubbleService.running }
    Function("startBubble") {
      ContextCompat.startForegroundService(context, Intent(context, BubbleService::class.java))
    }
    Function("stopBubble") {
      context.stopService(Intent(context, BubbleService::class.java))
      Unit
    }
  }
}
