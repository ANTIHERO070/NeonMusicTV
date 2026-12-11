package com.mitv.neonmusic

import android.content.Context
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.text.TextUtils
import android.util.Log
import android.view.Gravity
import android.view.View
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.view.WindowManager
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView

/**
 * Aviso de "canción nueva": una cápsula chiquita y casi transparente arriba a la derecha,
 * encima de lo que estés viendo. Dura 10 segundos y se va sola. No se puede tocar ni
 * enfocar: no estorba al control remoto.
 * Solo funciona si la tele le da a la app el permiso de "mostrar sobre otras apps".
 */
object SongToast {
    private const val SHOW_MS = 10_000L
    private val main = Handler(Looper.getMainLooper())

    private var view: LinearLayout? = null
    private var art: ImageView? = null
    private var title: TextView? = null
    private var artist: TextView? = null
    private val hide = Runnable { remove() }

    fun show(ctx: Context) = main.post {
        val app = ctx.applicationContext
        if (!Settings.canDrawOverlays(app)) {
            Log.i("NeonWeb", "aviso de canción: sin permiso para mostrarse encima")
            return@post
        }
        try {
            if (view == null) add(app)
            refresh()
            main.removeCallbacks(hide)
            main.postDelayed(hide, SHOW_MS)
            Log.i("NeonWeb", "aviso de canción: mostrado")
        } catch (e: Exception) {
            Log.i("NeonWeb", "aviso de canción: la tele no lo dejó mostrarse (${e.javaClass.simpleName})")
            view = null
        }
    }

    /** Cuando llega la portada tarde, se pone sin volver a empezar los 5 segundos. */
    fun refresh() {
        val p = NeonPlayer
        title?.text = p.title
        artist?.text = p.artist.ifEmpty { p.album }
        art?.let { a -> p.art.let { if (it != null) a.setImageBitmap(it) else a.setImageDrawable(null) } }
    }

    /** Al abrir la app o Control Neón: el aviso se quita al momento (ahí ya se ve la canción). */
    fun hideNow() = main.post { main.removeCallbacks(hide); remove() }

    private fun remove() {
        val v = view ?: return
        // la tele hace el desvanecido de salida (suave, sin recortes)
        try { v.context.getSystemService(WindowManager::class.java).removeView(v) } catch (_: Exception) {}
        view = null; art = null; title = null; artist = null
    }

    private fun px(c: Context, dp: Float) = dp * c.resources.displayMetrics.density
    private fun px(c: Context, dp: Int) = px(c, dp.toFloat()).toInt()
    private fun font(c: Context, p: String, d: Typeface) = try { Typeface.createFromAsset(c.assets, p) } catch (e: Exception) { d }
    private fun round(c: Context, color: Int, r: Float, stroke: Int = Color.TRANSPARENT) = GradientDrawable().apply {
        setColor(color); cornerRadius = px(c, r)
        if (stroke != Color.TRANSPARENT) setStroke(px(c, 1), stroke)
    }

    private fun add(c: Context) {
        val pill = LinearLayout(c).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            // más transparente que Control Neón: solo un aviso
            background = round(c, Color.argb(105, 8, 6, 18), 30f, Color.argb(55, 94, 242, 255))
            setPadding(px(c, 6), px(c, 6), px(c, 18), px(c, 6))
        }
        art = ImageView(c).apply {
            scaleType = ImageView.ScaleType.CENTER_CROP
            background = round(c, Color.argb(50, 255, 255, 255), 22f)
            clipToOutline = true
        }
        pill.addView(art, LinearLayout.LayoutParams(px(c, 44), px(c, 44)))
        val info = LinearLayout(c).apply { orientation = LinearLayout.VERTICAL; setPadding(px(c, 11), 0, 0, 0) }
        title = TextView(c).apply {
            typeface = font(c, "fonts/ChakraPetch-SemiBold.ttf", Typeface.DEFAULT_BOLD)
            textSize = 15f; setTextColor(Color.argb(235, 255, 255, 255))
            maxLines = 1; ellipsize = TextUtils.TruncateAt.END
            setShadowLayer(px(c, 3f), 0f, 0f, Color.argb(150, 0, 0, 0))
        }
        artist = TextView(c).apply {
            typeface = font(c, "fonts/Inter.ttf", Typeface.DEFAULT)
            textSize = 12f; setTextColor(Color.argb(170, 255, 255, 255))
            maxLines = 1; ellipsize = TextUtils.TruncateAt.END
            setShadowLayer(px(c, 3f), 0f, 0f, Color.argb(150, 0, 0, 0))
        }
        info.addView(title, LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT))
        info.addView(artist, LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT))
        title?.maxWidth = px(c, 220); artist?.maxWidth = px(c, 220)
        pill.addView(info)
        pill.visibility = View.VISIBLE

        val lp = WindowManager.LayoutParams(
            WRAP_CONTENT, WRAP_CONTENT,
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE or
                WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.TOP or Gravity.END
            x = px(c, 28); y = px(c, 24)
            setTitle("Neon cancion")
            // entrada y salida con el desvanecido de los avisos del sistema
            windowAnimations = android.R.style.Animation_Toast
        }
        c.getSystemService(WindowManager::class.java).addView(pill, lp)
        view = pill
    }
}
