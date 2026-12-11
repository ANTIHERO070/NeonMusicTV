package com.mitv.neonmusic

import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.media.MediaMetadata
import android.media.session.MediaSession
import android.media.session.PlaybackState
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.webkit.WebView
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

/**
 * El "cerebro" de la reproducción en segundo plano.
 *
 * - Recibe de la página (JavaScript) qué suena: título, artista, portada y estado.
 * - Mantiene la MediaSession, para que los botones del control funcionen fuera de la app.
 * - Enciende el servicio en primer plano SOLO cuando empieza a sonar algo.
 * - En pausa: a los 10 minutos apaga la sesión y el servicio.
 * - Detenido del todo: los apaga de inmediato.
 */
object NeonPlayer {
    private const val PAUSE_TIMEOUT_MS = 10 * 60 * 1000L

    // Estados de MusicKit (la librería de Apple dentro de la página)
    private const val MK_NONE = 0
    private const val MK_PLAYING = 2
    private const val MK_PAUSED = 3
    private const val MK_STOPPED = 4
    private const val MK_COMPLETED = 10

    private val main = Handler(Looper.getMainLooper())
    private val allowedCommand = Regex("^(play|pause|toggle|next|prev|seek:\\d{1,6})$")

    private lateinit var app: Context
    var webView: WebView? = null

    var session: MediaSession? = null
        private set
    var serviceOn = false
        private set

    var title = ""; private set
    var artist = ""; private set
    var album = ""; private set
    var art: Bitmap? = null; private set
    private var artUrl = ""
    var durationMs = 0L; private set
    private var positionMs = 0L
    private var positionAt = 0L
    /** Posición actual estimada (avanza sola mientras suena). */
    fun positionNow(): Long =
        if (isPlaying) (positionMs + SystemClock.elapsedRealtime() - positionAt).coerceAtMost(durationMs.coerceAtLeast(positionMs))
        else positionMs
    /** Quien quiera enterarse de cambios (el panel de Entradas). */
    val listeners = mutableSetOf<() -> Unit>()
    var hasPage = false; private set
    var isPlaying = false; private set
    /** Cuántas pantallas nuestras están a la vista (app o Control Neón): ahí no hace falta aviso. */
    var screensInFront = 0
    private var lastToastKey = ""

    private val pauseTimeout = Runnable { shutdown() }
    // Entre canciones MusicKit dice "detenido" un instante: esperamos antes de apagar,
    // porque volver a encender el servicio con la app fuera de pantalla puede fallar.
    private const val STOP_GRACE_MS = 8_000L
    private val stopTimeout = Runnable { if (!isPlaying) shutdown() }

    // ---- seguir sonando sobre la entrada HDMI de la tele
    private const val TV_INPUT_PKG = "com.tcl.tv"   // la app de la tele que muestra HDMI / canales
    private var wasPlaying = false
    private val resumes = ArrayDeque<Long>()
    private val resumeOverTv = Runnable {
        if (isPlaying) return@Runnable
        if (!tvInputInFront()) { android.util.Log.i("NeonWeb", "pausa ajena, pero no es la entrada de la tele: no reanudo"); return@Runnable }
        val now = SystemClock.elapsedRealtime()
        while (resumes.isNotEmpty() && now - resumes.first() > 60_000) resumes.removeFirst()
        if (resumes.size >= 3) { android.util.Log.i("NeonWeb", "la tele pausó 3 veces en 1 min: dejo de insistir"); return@Runnable }
        resumes.addLast(now)
        android.util.Log.i("NeonWeb", "la entrada de la tele pausó la música: reanudo")
        command("play")
    }

    fun init(context: Context) {
        app = context.applicationContext
    }

    /** Manda una orden (play, pausa, siguiente...) a la página. */
    fun command(cmd: String) {
        if (!allowedCommand.matches(cmd)) return
        main.post { webView?.evaluateJavascript("window.__neon&&__neon.command('$cmd')", null) }
    }

    /** Llega desde la página cada vez que cambia la canción o el estado. */
    fun onPageState(json: String) {
        val o = try { JSONObject(json) } catch (e: Exception) { return }
        main.post { apply(o) }
    }

    private fun apply(o: JSONObject) {
        val state = o.optInt("state", MK_NONE)
        title = o.optString("title").take(200)
        artist = o.optString("artist").take(200)
        album = o.optString("album").take(200)
        durationMs = (o.optDouble("dur", 0.0) * 1000).toLong()
        positionMs = (o.optDouble("pos", 0.0) * 1000).toLong()
        positionAt = SystemClock.elapsedRealtime()
        hasPage = true
        val newArt = o.optString("art")
        if (newArt != artUrl) { artUrl = newArt; art = null; loadArt(newArt) }

        when (state) {
            MK_PLAYING -> {
                isPlaying = true
                wasPlaying = true
                main.removeCallbacks(pauseTimeout)
                main.removeCallbacks(stopTimeout)
                main.removeCallbacks(resumeOverTv)
                ensureSession().isActive = true
                if (!serviceOn) {
                    serviceOn = PlaybackService.start(app)
                }
                // canción nueva sonando con la app fuera de pantalla: aviso en la esquina
                val key = "$title|$artist"
                if (title.isNotEmpty() && key != lastToastKey) {
                    lastToastKey = key
                    android.util.Log.i("NeonWeb", "canción nueva; pantallas nuestras a la vista: $screensInFront")
                    if (screensInFront <= 0) SongToast.show(app)
                }
            }
            MK_PAUSED -> {
                val userAgo = o.optLong("userAgo", Long.MAX_VALUE)
                val byOther = wasPlaying && userAgo > 3_000 // nadie tocó pausa: fue otra app o la tele
                isPlaying = false
                wasPlaying = false
                main.removeCallbacks(pauseTimeout)
                main.removeCallbacks(stopTimeout)
                if (session?.isActive == true) main.postDelayed(pauseTimeout, PAUSE_TIMEOUT_MS)
                if (byOther) { main.removeCallbacks(resumeOverTv); main.postDelayed(resumeOverTv, 1_500) }
            }
            MK_STOPPED, MK_COMPLETED, MK_NONE -> {
                isPlaying = false
                main.removeCallbacks(stopTimeout)
                if (serviceOn || session?.isActive == true) main.postDelayed(stopTimeout, STOP_GRACE_MS)
            }
            else -> { /* cargando, buscando, entre canciones: no cambiamos nada */ }
        }
        publish(state)
        listeners.toList().forEach { it() }
    }

    private fun publish(mkState: Int) {
        val s = session ?: return
        if (!s.isActive) return
        val pbState = when (mkState) {
            MK_PLAYING -> PlaybackState.STATE_PLAYING
            MK_PAUSED -> PlaybackState.STATE_PAUSED
            1, 6, 8, 9 -> PlaybackState.STATE_BUFFERING
            else -> if (isPlaying) PlaybackState.STATE_PLAYING else PlaybackState.STATE_PAUSED
        }
        s.setPlaybackState(
            PlaybackState.Builder()
                .setActions(
                    PlaybackState.ACTION_PLAY or PlaybackState.ACTION_PAUSE or
                        PlaybackState.ACTION_PLAY_PAUSE or PlaybackState.ACTION_SKIP_TO_NEXT or
                        PlaybackState.ACTION_SKIP_TO_PREVIOUS or PlaybackState.ACTION_SEEK_TO or
                        PlaybackState.ACTION_STOP
                )
                .setState(pbState, positionMs, if (pbState == PlaybackState.STATE_PLAYING) 1f else 0f,
                    SystemClock.elapsedRealtime())
                .build()
        )
        val m = MediaMetadata.Builder()
            .putString(MediaMetadata.METADATA_KEY_TITLE, title)
            .putString(MediaMetadata.METADATA_KEY_ARTIST, artist)
            .putString(MediaMetadata.METADATA_KEY_ALBUM, album)
            .putString(MediaMetadata.METADATA_KEY_DISPLAY_TITLE, title)
            .putString(MediaMetadata.METADATA_KEY_DISPLAY_SUBTITLE, artist)
            .putLong(MediaMetadata.METADATA_KEY_DURATION, durationMs)
        art?.let {
            m.putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART, it)
            m.putBitmap(MediaMetadata.METADATA_KEY_ART, it)
        }
        s.setMetadata(m.build())
        if (serviceOn) PlaybackService.refresh(app)
    }

    private fun ensureSession(): MediaSession {
        session?.let { return it }
        val s = MediaSession(app, "NeonMusica")
        s.setCallback(object : MediaSession.Callback() {
            override fun onPlay() = command("play")
            override fun onPause() = command("pause")
            override fun onStop() = command("pause")
            override fun onSkipToNext() = command("next")
            override fun onSkipToPrevious() = command("prev")
            override fun onSeekTo(pos: Long) = command("seek:${pos / 1000}")
        })
        s.setSessionActivity(openAppIntent())
        session = s
        return s
    }

    /** Al tocar la sesión (o la notificación) se vuelve a la app, en "Reproduciendo". */
    fun openAppIntent(): PendingIntent {
        val i = Intent(app, MainActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            .putExtra(MainActivity.EXTRA_OPEN, "now")
        return PendingIntent.getActivity(app, 1, i,
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    }

    /** ¿Lo último que se abrió en pantalla es la entrada de la tele (HDMI / canales)? */
    private fun tvInputInFront(): Boolean {
        val usm = app.getSystemService(android.app.usage.UsageStatsManager::class.java) ?: return false
        val now = System.currentTimeMillis()
        val ev = try { usm.queryEvents(now - 15 * 60_000, now) } catch (e: Exception) { return false }
        val e = android.app.usage.UsageEvents.Event()
        var last: String? = null
        while (ev.hasNextEvent()) {
            ev.getNextEvent(e)
            if (e.eventType == android.app.usage.UsageEvents.Event.ACTIVITY_RESUMED) last = e.packageName
        }
        android.util.Log.i("NeonWeb", "en pantalla: $last")
        return last == TV_INPUT_PKG
    }

    /** Apaga sesión y servicio (pausa larga, música detenida o app cerrada). */
    fun shutdown() {
        main.removeCallbacks(pauseTimeout)
        main.removeCallbacks(stopTimeout)
        main.removeCallbacks(resumeOverTv)
        session?.let {
            it.isActive = false
            it.release()
        }
        session = null
        if (serviceOn) {
            serviceOn = false
            PlaybackService.stop(app)
        }
    }

    private fun loadArt(url: String) {
        if (url.isEmpty()) return
        val host = Uri.parse(url).host ?: return
        if (!url.startsWith("https://") ||
            !(host.endsWith(".mzstatic.com") || host.endsWith(".apple.com"))) return
        Thread {
            val bmp = try {
                val c = URL(url).openConnection() as HttpURLConnection
                c.connectTimeout = 8000; c.readTimeout = 8000
                c.inputStream.use { BitmapFactory.decodeStream(it) }
            } catch (e: Exception) { null }
            main.post {
                if (url == artUrl && bmp != null) {
                    art = bmp
                    SongToast.refresh()
                    listeners.toList().forEach { it() }
                    publish(if (isPlaying) MK_PLAYING else MK_PAUSED)
                }
            }
        }.start()
    }
}
