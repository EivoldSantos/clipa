package expo.modules.sharebubble

import android.annotation.SuppressLint
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.IBinder
import android.provider.Settings
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.ViewConfiguration
import android.view.ViewOutlineProvider
import android.view.WindowManager
import android.widget.ImageView
import android.widget.TextView
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import kotlin.math.hypot

// Messenger-style floating bubble. It never reads the clipboard: a tap only opens the app,
// which reads it while in the foreground (Android 10+ blocks background clipboard access).
class BubbleService : Service() {
  companion object {
    @Volatile var running = false
    private const val CHANNEL = "bubble"
    private const val NOTIFICATION_ID = 4217
    private const val ACTION_STOP = "expo.modules.sharebubble.STOP"
  }

  private var wm: WindowManager? = null
  private var bubble: View? = null
  private var closeTarget: View? = null
  private val bubbleParams by lazy { overlayParams(dp(56), touchable = true) }

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    // startForeground must run within seconds of startForegroundService, even when stopping right away.
    startInForeground()
    if (intent?.action == ACTION_STOP || !Settings.canDrawOverlays(this)) {
      stopSelf()
      return START_NOT_STICKY
    }
    if (bubble == null) showBubble()
    running = true
    return START_STICKY
  }

  override fun onDestroy() {
    running = false
    bubble?.let { runCatching { wm?.removeView(it) } }
    bubble = null
    hideCloseTarget()
    super.onDestroy()
  }

  private fun dp(value: Int) = (value * resources.displayMetrics.density).toInt()

  private fun startInForeground() {
    val manager = getSystemService(NotificationManager::class.java)
    if (Build.VERSION.SDK_INT >= 26) {
      manager.createNotificationChannel(NotificationChannel(CHANNEL, "Bolha flutuante", NotificationManager.IMPORTANCE_LOW))
    }
    val stop = PendingIntent.getService(
      this, 0, Intent(this, BubbleService::class.java).setAction(ACTION_STOP), PendingIntent.FLAG_IMMUTABLE
    )
    val open = packageManager.getLaunchIntentForPackage(packageName)?.let {
      PendingIntent.getActivity(this, 1, it, PendingIntent.FLAG_IMMUTABLE)
    }
    val notification = NotificationCompat.Builder(this, CHANNEL)
      .setSmallIcon(android.R.drawable.stat_sys_download_done)
      .setContentTitle("Bolha ativa")
      .setContentText("Copie um link do TikTok ou do X e toque na bolha para baixar.")
      .setOngoing(true)
      .setContentIntent(open)
      .addAction(0, "Desligar", stop)
      .build()
    val type = if (Build.VERSION.SDK_INT >= 34) ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE else 0
    ServiceCompat.startForeground(this, NOTIFICATION_ID, notification, type)
  }

  private fun overlayParams(size: Int, touchable: Boolean): WindowManager.LayoutParams {
    @Suppress("DEPRECATION")
    val type = if (Build.VERSION.SDK_INT >= 26) WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
    else WindowManager.LayoutParams.TYPE_PHONE
    var flags = WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
    if (!touchable) flags = flags or WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE
    return WindowManager.LayoutParams(size, size, type, flags, PixelFormat.TRANSLUCENT)
  }

  @SuppressLint("ClickableViewAccessibility")
  private fun showBubble() {
    val manager = getSystemService(WINDOW_SERVICE) as WindowManager
    wm = manager
    val view = ImageView(this).apply {
      setImageDrawable(packageManager.getApplicationIcon(packageName))
      background = GradientDrawable().apply { shape = GradientDrawable.OVAL; setColor(Color.WHITE) }
      outlineProvider = ViewOutlineProvider.BACKGROUND
      clipToOutline = true
      contentDescription = "Abrir Clipa"
      setOnTouchListener(DragListener())
    }
    bubbleParams.gravity = Gravity.TOP or Gravity.START
    bubbleParams.x = 0
    bubbleParams.y = resources.displayMetrics.heightPixels / 3
    manager.addView(view, bubbleParams)
    bubble = view
  }

  private fun showCloseTarget() {
    if (closeTarget != null) return
    val view = TextView(this).apply {
      text = "✕"
      textSize = 22f
      setTextColor(Color.WHITE)
      gravity = Gravity.CENTER
      background = GradientDrawable().apply { shape = GradientDrawable.OVAL; setColor(Color.argb(200, 30, 30, 30)) }
    }
    val params = overlayParams(dp(64), touchable = false).apply {
      gravity = Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL
      y = dp(48)
    }
    wm?.addView(view, params)
    closeTarget = view
  }

  private fun hideCloseTarget() {
    closeTarget?.let { runCatching { wm?.removeView(it) } }
    closeTarget = null
  }

  // Finger near the ✕ (bottom center) when released.
  private fun isOverCloseTarget(rawX: Float, rawY: Float): Boolean {
    val metrics = resources.displayMetrics
    val cx = metrics.widthPixels / 2f
    val cy = metrics.heightPixels - dp(48) - dp(32).toFloat()
    return hypot(rawX - cx, rawY - cy) < dp(72)
  }

  // shortcut: snaps without animation; add a ValueAnimator if it feels abrupt.
  private fun snapToEdge(view: View) {
    val width = resources.displayMetrics.widthPixels
    bubbleParams.x = if (bubbleParams.x + view.width / 2 < width / 2) 0 else width - view.width
    wm?.updateViewLayout(view, bubbleParams)
  }

  private fun openApp() {
    ShareBubbleModule.deliverBubbleTap()
    // Allowed from the background because the app holds SYSTEM_ALERT_WINDOW.
    packageManager.getLaunchIntentForPackage(packageName)?.let {
      it.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_REORDER_TO_FRONT)
      startActivity(it)
    }
  }

  private inner class DragListener : View.OnTouchListener {
    private val slop = ViewConfiguration.get(this@BubbleService).scaledTouchSlop
    private var downX = 0f
    private var downY = 0f
    private var startX = 0
    private var startY = 0
    private var dragging = false

    override fun onTouch(view: View, event: MotionEvent): Boolean {
      when (event.actionMasked) {
        MotionEvent.ACTION_DOWN -> {
          downX = event.rawX
          downY = event.rawY
          startX = bubbleParams.x
          startY = bubbleParams.y
          dragging = false
        }
        MotionEvent.ACTION_MOVE -> {
          val dx = event.rawX - downX
          val dy = event.rawY - downY
          if (!dragging && hypot(dx, dy) > slop) {
            dragging = true
            showCloseTarget()
          }
          if (dragging) {
            bubbleParams.x = startX + dx.toInt()
            bubbleParams.y = startY + dy.toInt()
            wm?.updateViewLayout(view, bubbleParams)
          }
        }
        MotionEvent.ACTION_UP -> {
          if (!dragging) {
            openApp()
          } else {
            hideCloseTarget()
            if (isOverCloseTarget(event.rawX, event.rawY)) stopSelf() else snapToEdge(view)
          }
        }
        MotionEvent.ACTION_CANCEL -> if (dragging) {
          hideCloseTarget()
          snapToEdge(view)
        }
      }
      return true
    }
  }
}
