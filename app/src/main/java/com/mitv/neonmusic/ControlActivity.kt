package com.mitv.neonmusic

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.text.TextUtils
import android.util.Log
import android.view.Gravity
import android.view.KeyEvent
import android.view.View
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.view.WindowManager
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView

/**
 * "Control Neón": una cápsula pequeña y semitransparente abajo al centro, encima de lo que
 * estés viendo (también un juego en HDMI). Anterior / pausa / siguiente, y se cierra sola.
 * La abre la app aparte "Control Neón" desde el panel del botón de Entradas.
 */
class ControlActivity : Activity() {
    private val main = Handler(Looper.getMainLooper())
    private val CYAN = Color.parseColor("#5EF2FF")
    private val HIDE_AFTER_MS = 7_000L

    private lateinit var art: ImageView
    private lateinit var title: TextView
    private lateinit var artist: TextView
    private lateinit var fill: View
    private lateinit var track: FrameLayout
    private lateinit var prevBtn: Icon
    private lateinit var playBtn: Icon
    private lateinit var nextBtn: Icon
    private lateinit var openBtn: TextView

    private val close = Runnable { finish() }
    private val onChange: () -> Unit = { main.post { refresh() } }
    private val tick = object : Runnable {
        override fun run() { refresh(); main.postDelayed(this, 500) }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        NeonPlayer.init(this)
        window.setLayout(MATCH_PARENT, WRAP_CONTENT)
        window.setGravity(Gravity.BOTTOM)
        window.clearFlags(WindowManager.LayoutParams.FLAG_DIM_BEHIND)
        setContentView(build())
        refresh()
        (if (NeonPlayer.hasPage && NeonPlayer.title.isNotEmpty()) playBtn else openBtn).requestFocus()
    }

    override fun onResume() {
        super.onResume()
        NeonPlayer.screensInFront++
        SongToast.hideNow()
        NeonPlayer.listeners += onChange
        main.post(tick)
        poke()
    }

    override fun onPause() {
        super.onPause()
        NeonPlayer.screensInFront--
        NeonPlayer.listeners -= onChange
        main.removeCallbacks(tick)
        main.removeCallbacks(close)
        finish() // si se va a otro lado, la barra no se queda escondida esperando
    }

    /** Cada tecla reinicia la cuenta para cerrarse sola. */
    private fun poke() { main.removeCallbacks(close); main.postDelayed(close, HIDE_AFTER_MS) }

    override fun dispatchKeyEvent(event: KeyEvent): Boolean { poke(); return super.dispatchKeyEvent(event) }

    // ------------------------------------------------------------ vista
    private fun px(dp: Float) = dp * resources.displayMetrics.density
    private fun px(dp: Int) = px(dp.toFloat()).toInt()
    private fun font(p: String, d: Typeface) = try { Typeface.createFromAsset(assets, p) } catch (e: Exception) { d }

    private fun round(color: Int, r: Float, stroke: Int = Color.TRANSPARENT) = GradientDrawable().apply {
        setColor(color); cornerRadius = px(r)
        if (stroke != Color.TRANSPARENT) setStroke(px(1), stroke)
    }

    private fun build(): View {
        val semi = font("fonts/ChakraPetch-SemiBold.ttf", Typeface.DEFAULT_BOLD)
        val inter = font("fonts/Inter.ttf", Typeface.DEFAULT)

        val root = FrameLayout(this).apply { setPadding(0, 0, 0, px(36)); clipChildren = false; clipToPadding = false }
        val pill = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            // vidrio oscuro: deja ver el juego / video de atrás
            background = round(Color.argb(140, 8, 6, 18), 34f, Color.argb(70, 94, 242, 255))
            setPadding(px(8), px(8), px(14), px(8))
            // el botón elegido crece un poco: que no se recorte en la orilla
            clipChildren = false; clipToPadding = false
        }
        art = ImageView(this).apply {
            scaleType = ImageView.ScaleType.CENTER_CROP
            background = round(Color.argb(60, 255, 255, 255), 26f)
            clipToOutline = true
        }
        pill.addView(art, LinearLayout.LayoutParams(px(52), px(52)))

        val info = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(px(12), 0, px(14), 0) }
        title = TextView(this).apply {
            typeface = semi; textSize = 15f; setTextColor(Color.WHITE)
            maxLines = 1; ellipsize = TextUtils.TruncateAt.END
            setShadowLayer(px(4f), 0f, 0f, Color.argb(160, 0, 0, 0))
        }
        artist = TextView(this).apply {
            typeface = inter; textSize = 11.5f; setTextColor(Color.argb(185, 255, 255, 255))
            maxLines = 1; ellipsize = TextUtils.TruncateAt.END
            setShadowLayer(px(4f), 0f, 0f, Color.argb(160, 0, 0, 0))
        }
        track = FrameLayout(this).apply { background = round(Color.argb(45, 255, 255, 255), 2f) }
        fill = View(this).apply { background = round(CYAN, 2f) }
        track.addView(fill, FrameLayout.LayoutParams(0, MATCH_PARENT))
        info.addView(title, LinearLayout.LayoutParams(px(230), WRAP_CONTENT))
        info.addView(artist, LinearLayout.LayoutParams(px(230), WRAP_CONTENT))
        info.addView(track, LinearLayout.LayoutParams(px(230), px(2)).apply { topMargin = px(7) })
        pill.addView(info)

        prevBtn = Icon(this, Icon.PREV) { NeonPlayer.command("prev") }
        playBtn = Icon(this, Icon.PLAY) { NeonPlayer.command("toggle") }
        nextBtn = Icon(this, Icon.NEXT) { NeonPlayer.command("next") }
        for (b in listOf(prevBtn, playBtn, nextBtn)) {
            pill.addView(b, LinearLayout.LayoutParams(px(44), px(44)).apply { marginStart = px(4) })
        }
        openBtn = TextView(this).apply {
            text = getString(R.string.open_btn); typeface = semi; textSize = 12f; letterSpacing = 0.15f
            gravity = Gravity.CENTER; isFocusable = true
            setPadding(px(16), 0, px(16), 0)
            val idle = round(Color.argb(40, 94, 242, 255), 22f, Color.argb(110, 94, 242, 255))
            val on = round(CYAN, 22f)
            background = idle; setTextColor(Color.WHITE)
            setOnFocusChangeListener { _, f -> background = if (f) on else idle; setTextColor(if (f) Color.parseColor("#07060F") else Color.WHITE) }
            setOnClickListener { openApp() }
        }
        pill.addView(openBtn, LinearLayout.LayoutParams(WRAP_CONTENT, px(44)).apply { marginStart = px(4) })

        root.addView(pill, FrameLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT, Gravity.CENTER_HORIZONTAL or Gravity.BOTTOM))
        // entrada suave desde abajo
        pill.alpha = 0f; pill.translationY = px(16f)
        pill.animate().alpha(1f).translationY(0f).setDuration(180).start()
        return root
    }

    private fun refresh() {
        val p = NeonPlayer
        val has = p.hasPage && p.title.isNotEmpty()
        title.text = if (has) p.title else getString(R.string.nothing_playing)
        artist.text = if (has) p.artist.ifEmpty { p.album } else getString(R.string.open_app_hint)
        p.art.let { if (it != null && has) art.setImageBitmap(it) else art.setImageDrawable(null) }
        playBtn.setKind(if (p.isPlaying) Icon.PAUSE else Icon.PLAY)
        for (b in listOf(prevBtn, playBtn, nextBtn)) b.visibility = if (has) View.VISIBLE else View.GONE
        openBtn.visibility = if (has) View.GONE else View.VISIBLE
        track.visibility = if (has) View.VISIBLE else View.INVISIBLE
        val dur = p.durationMs.coerceAtLeast(1)
        val w = track.width
        if (w > 0) {
            val lp = fill.layoutParams
            lp.width = (w * p.positionNow().coerceIn(0, dur) / dur).toInt()
            fill.layoutParams = lp
        }
    }

    private fun openApp() {
        try {
            startActivity(Intent(this, MainActivity::class.java)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                .putExtra(MainActivity.EXTRA_OPEN, "now"))
        } catch (e: Exception) { Log.i("NeonWeb", "control: no se pudo abrir la app") }
        finish()
    }

    /** Botón redondo con el ícono dibujado (nítido a cualquier tamaño). */
    private class Icon(ctx: Context, private var kind: Int, onOk: () -> Unit) : View(ctx) {
        companion object { const val PREV = 0; const val PLAY = 1; const val PAUSE = 2; const val NEXT = 3 }
        private val CYAN = Color.parseColor("#5EF2FF")
        private val p = Paint(Paint.ANTI_ALIAS_FLAG)
        private val path = Path()

        init {
            isFocusable = true
            setOnClickListener { onOk() }
            setOnFocusChangeListener { v, f ->
                v.animate().scaleX(if (f) 1.1f else 1f).scaleY(if (f) 1.1f else 1f).setDuration(110).start()
                invalidate()
            }
        }

        fun setKind(k: Int) { if (k != kind) { kind = k; invalidate() } }

        override fun onDraw(c: Canvas) {
            val w = width.toFloat(); val h = height.toFloat(); val cx = w / 2; val cy = h / 2
            val main = kind == PLAY || kind == PAUSE
            p.style = Paint.Style.FILL
            val r = w / 2 - 1f
            if (isFocused) { p.color = CYAN; c.drawCircle(cx, cy, r, p) }
            else if (main) { p.color = Color.argb(45, 255, 255, 255); c.drawCircle(cx, cy, r, p) }
            p.color = if (isFocused) Color.parseColor("#07060F") else Color.WHITE
            val s = w * (if (main) 0.2f else 0.17f)
            path.reset()
            when (kind) {
                PLAY -> { path.moveTo(cx - s * 0.7f, cy - s); path.lineTo(cx - s * 0.7f, cy + s); path.lineTo(cx + s * 1.05f, cy); path.close() }
                PAUSE -> {
                    val bw = s * 0.55f
                    c.drawRoundRect(cx - s * 0.75f, cy - s, cx - s * 0.75f + bw, cy + s, bw / 3, bw / 3, p)
                    c.drawRoundRect(cx + s * 0.75f - bw, cy - s, cx + s * 0.75f, cy + s, bw / 3, bw / 3, p)
                }
                PREV -> {
                    path.moveTo(cx + s, cy - s); path.lineTo(cx + s, cy + s); path.lineTo(cx - s * 0.5f, cy); path.close()
                    c.drawRoundRect(cx - s, cy - s, cx - s * 0.62f, cy + s, s * 0.12f, s * 0.12f, p)
                }
                NEXT -> {
                    path.moveTo(cx - s, cy - s); path.lineTo(cx - s, cy + s); path.lineTo(cx + s * 0.5f, cy); path.close()
                    c.drawRoundRect(cx + s * 0.62f, cy - s, cx + s, cy + s, s * 0.12f, s * 0.12f, p)
                }
            }
            if (!path.isEmpty) c.drawPath(path, p)
        }
    }
}
