package com.mitv.neonmusic

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.IBinder

/**
 * Servicio "en primer plano" de tipo mediaPlayback.
 * Le dice a Android: "esta app está reproduciendo música, no la cierres".
 * No reproduce nada por sí mismo: la música la reproduce la página dentro del WebView.
 * Solo lo enciende NeonPlayer cuando presionas Play.
 */
class PlaybackService : Service() {

    companion object {
        private const val CHANNEL = "playback"
        private const val NOTIF_ID = 7

        /** Devuelve true si el servicio pudo iniciarse. */
        fun start(ctx: Context): Boolean = try {
            ctx.startForegroundService(Intent(ctx, PlaybackService::class.java))
            true
        } catch (e: Exception) {
            // Android no deja iniciar servicios desde segundo plano en algunos casos.
            false
        }

        fun stop(ctx: Context) {
            ctx.stopService(Intent(ctx, PlaybackService::class.java))
        }

        fun refresh(ctx: Context) {
            val nm = ctx.getSystemService(NotificationManager::class.java)
            nm.notify(NOTIF_ID, build(ctx))
        }

        private fun build(ctx: Context): Notification {
            val style = Notification.MediaStyle()
            NeonPlayer.session?.let { style.setMediaSession(it.sessionToken) }
            return Notification.Builder(ctx, CHANNEL)
                .setSmallIcon(R.drawable.ic_stat_music)
                .setContentTitle(NeonPlayer.title.ifEmpty { ctx.getString(R.string.app_name) })
                .setContentText(NeonPlayer.artist.ifEmpty {
                    ctx.getString(if (NeonPlayer.isPlaying) R.string.now_playing else R.string.paused)
                })
                .setLargeIcon(NeonPlayer.art)
                .setStyle(style)
                .setContentIntent(NeonPlayer.openAppIntent())
                .setOngoing(true)
                .setShowWhen(false)
                .setCategory(Notification.CATEGORY_TRANSPORT)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .build()
        }
    }

    override fun onCreate() {
        super.onCreate()
        val nm = getSystemService(NotificationManager::class.java)
        val ch = NotificationChannel(CHANNEL, getString(R.string.channel_name), NotificationManager.IMPORTANCE_LOW)
        ch.description = getString(R.string.channel_desc)
        ch.setShowBadge(false)
        nm.createNotificationChannel(ch)
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        startForeground(NOTIF_ID, build(this), ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK)
        // Si Android mata el proceso, no lo revivimos solo (nunca arrancar sin que presiones Play).
        return START_NOT_STICKY
    }

    override fun onTaskRemoved(rootIntent: Intent?) {
        NeonPlayer.shutdown()
        stopSelf()
    }

    override fun onBind(intent: Intent?): IBinder? = null
}
