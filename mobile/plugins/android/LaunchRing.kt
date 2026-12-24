package __PACKAGE__

import android.animation.ValueAnimator
import android.app.Activity
import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.drawable.LayerDrawable
import android.os.Build
import android.view.View
import android.view.ViewGroup
import android.view.ViewTreeObserver
import android.view.animation.LinearInterpolator
import android.widget.FrameLayout
import expo.modules.splashscreen.SplashScreenManager

/**
 * The loading arc, drawn natively so it turns from the moment the window
 * opens, before the app's code has loaded (a second or more on a slow
 * phone, longer in a development build while the code downloads).
 *
 * It sits behind the app, over the window's splash look (the mark, from
 * plugins/with-launch-window.js), and matches the arc in
 * src/components/launch-screen.tsx in size, place, colour and speed, so
 * It removes itself once the app has faded in and swapped the window to its
 * plain background (useAppReveal in src/components/launch-screen.tsx); until
 * then the app is invisible over it, so this is the only arc on Android.
 *
 * Generated into the Android project by plugins/with-launch-window.js.
 */
object LaunchRing {
  // The same arc as launch-screen.tsx draws on iOS: MARK_SIZE 88,
  // RING_GAP 14, RING_STROKE 3, a fifth of the circle, one turn in 1100 ms.
  private const val RING_SIZE_DP = 88 + 2 * (14 + 3)
  private const val STROKE_DP = 3f
  private const val SWEEP = 360f * 0.2f
  private const val TURN_MS = 1100L
  // Under about a second a wait needs no indicator (NN/g's response-time
  // limits), so a quick start never shows it.
  private const val SHOW_DELAY_MS = 1000L
  private val COLOR = Color.parseColor("#1CBA79")

  fun attach(activity: Activity) {
    // The system splash would otherwise stay up, still, until the app's
    // code draws. The window behind it looks the same, so let it go at
    // the first frame and show the arc turning instead.
    SplashScreenManager.hide()

    // "Remove animations" (Android's reduce motion): no arc, rather than
    // a frozen one.
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !ValueAnimator.areAnimatorsEnabled()) return

    val decor = activity.window.decorView as ViewGroup
    val density = activity.resources.displayMetrics.density
    val size = (RING_SIZE_DP * density).toInt()
    val ring = RingView(activity, STROKE_DP * density)
    ring.alpha = 0f
    ring.contentDescription = activity.applicationInfo.loadLabel(activity.packageManager)
    // Index 0: behind the app's views, which cover it as soon as they draw.
    decor.addView(ring, 0, FrameLayout.LayoutParams(size, size, android.view.Gravity.CENTER))
    ring.animate().alpha(1f).setStartDelay(SHOW_DELAY_MS).setDuration(300).start()

    decor.viewTreeObserver.addOnPreDrawListener(object : ViewTreeObserver.OnPreDrawListener {
      override fun onPreDraw(): Boolean {
        // The app has replaced the splash-look window background: it's up.
        if (decor.background !is LayerDrawable) {
          decor.viewTreeObserver.removeOnPreDrawListener(this)
          ring.stop()
          decor.removeView(ring)
        }
        return true
      }
    })
  }

  private class RingView(context: Context, private val stroke: Float) : View(context) {
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      style = Paint.Style.STROKE
      strokeWidth = stroke
      strokeCap = Paint.Cap.ROUND
      color = COLOR
    }
    private val bounds = RectF()
    private var angle = 0f
    private val turn = ValueAnimator.ofFloat(0f, 360f).apply {
      duration = TURN_MS
      repeatCount = ValueAnimator.INFINITE
      interpolator = LinearInterpolator()
      addUpdateListener {
        angle = it.animatedValue as Float
        invalidate()
      }
    }

    override fun onAttachedToWindow() {
      super.onAttachedToWindow()
      turn.start()
    }

    override fun onDetachedFromWindow() {
      turn.cancel()
      super.onDetachedFromWindow()
    }

    fun stop() = turn.cancel()

    override fun onDraw(canvas: Canvas) {
      val inset = stroke / 2
      bounds.set(inset, inset, width - inset, height - inset)
      canvas.drawArc(bounds, angle, SWEEP, false, paint)
    }
  }
}
