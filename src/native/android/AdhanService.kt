package com.youmuslim.app

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.MediaPlayer
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager

/**
 * You Muslim — Adhan playback service (Android).
 *
 * Contract: play res/raw/adhan.mp3 through the SPEAKER at alarm/music
 * volume for EXACTLY 20 seconds, then stop and release everything.
 * A single hardware-key press (handled in MainActivity.onKeyDown, and by
 * stopping this service) ends playback immediately.
 *
 * Scheduling: Capacitor LocalNotifications (see src/native/adhanScheduler.ts)
 * fire at the exact prayer times; on notification tap / alarm broadcast,
 * start this service with ACTION_PLAY. Re-scheduling happens in the app
 * (daily + on open + on location change) and after reboot via BootReceiver.
 */
class AdhanService : Service() {

    private var player: MediaPlayer? = null
    private var wakeLock: PowerManager.WakeLock? = null
    private val handler = Handler(Looper.getMainLooper())
    private val stopRunnable = Runnable { stopSelfPlayback() }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            stopSelfPlayback()
            return START_NOT_STICKY
        }
        startForeground(NOTIF_ID, buildNotification())
        play()
        return START_NOT_STICKY
    }

    private fun play() {
        stopPlayer()
        isPlaying = true
        wakeLock = (getSystemService(Context.POWER_SERVICE) as PowerManager)
            .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "youmuslim:adhan")
            .apply { acquire(30_000) } // a little longer than the 20 s playback

        player = MediaPlayer().apply {
            setAudioAttributes(
                AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ALARM)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build(),
            )
            setDataSource(
                this@AdhanService,
                android.net.Uri.parse("android.resource://$packageName/${R.raw.adhan}"),
            )
            isLooping = false
            setOnCompletionListener { stopSelfPlayback() }
            prepare()
            start()
        }
        // The 20-second rule is enforced here, whatever the file length is.
        handler.postDelayed(stopRunnable, ADHAN_DURATION_MS)
    }

    private fun stopSelfPlayback() {
        handler.removeCallbacks(stopRunnable)
        stopPlayer()
        isPlaying = false
        wakeLock?.let { if (it.isHeld) it.release() }
        wakeLock = null
        stopForeground(STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    private fun stopPlayer() {
        player?.let { runCatching { if (it.isPlaying) it.stop() }; it.release() }
        player = null
    }

    override fun onDestroy() {
        stopSelfPlayback()
        super.onDestroy()
    }

    private fun buildNotification(): Notification {
        val manager = getSystemService(NotificationManager::class.java)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            manager.createNotificationChannel(
                NotificationChannel(CHANNEL_ID, "Adhan", NotificationManager.IMPORTANCE_HIGH).apply {
                    description = "Adhan at prayer time (20 seconds)"
                },
            )
        }
        val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Notification.Builder(this, CHANNEL_ID)
        } else {
            @Suppress("DEPRECATION") Notification.Builder(this)
        }
        return builder
            .setContentTitle("You Muslim — Adhan")
            .setContentText("Playing the Adhan (20 seconds). Press volume or power to stop.")
            .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
            .build()
    }

    companion object {
        const val ACTION_PLAY = "com.youmuslim.app.ADHAN_PLAY"
        const val ACTION_STOP = "com.youmuslim.app.ADHAN_STOP"
        const val ADHAN_DURATION_MS = 20_000L
        private const val CHANNEL_ID = "adhan"
        private const val NOTIF_ID = 4201

        @Volatile
        var isPlaying: Boolean = false
            private set

        fun play(context: Context) {
            val intent = Intent(context, AdhanService::class.java).setAction(ACTION_PLAY)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startForegroundService(intent)
            } else {
                context.startService(intent)
            }
        }

        fun stop(context: Context) {
            context.startService(Intent(context, AdhanService::class.java).setAction(ACTION_STOP))
        }
    }
}
