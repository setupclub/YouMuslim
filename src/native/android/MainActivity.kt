package com.youmuslim.app

import android.graphics.Color
import android.os.Bundle
import android.view.KeyEvent
import androidx.core.view.WindowCompat
import com.getcapacitor.BridgeActivity

/**
 * YouMuslim — MainActivity
 * - Registers YmNativePlugin (native GPS, TTS, magnetic declination)
 * - Matches the app's Emerald status bar palette
 * - Hardware-key Adhan stop (Volume Up, Volume Down, Power) for foreground playback
 */
class MainActivity : BridgeActivity() {

    @Suppress("DEPRECATION")
    override fun onCreate(savedInstanceState: Bundle?) {
        // Native GPS, text-to-speech, and compass correction used by the web app
        registerPlugin(YmNativePlugin::class.java)
        super.onCreate(savedInstanceState)

        try {
            window.statusBarColor = Color.parseColor("#0A3B2E")
            window.navigationBarColor = Color.parseColor("#0A3B2E")
            val controller = WindowCompat.getInsetsController(window, window.decorView)
            controller.isAppearanceLightStatusBars = false
            controller.isAppearanceLightNavigationBars = false
        } catch (_: Throwable) {
        }
    }

    override fun onKeyDown(keyCode: Int, event: KeyEvent?): Boolean {
        val stopKeys = intArrayOf(
            KeyEvent.KEYCODE_VOLUME_UP,
            KeyEvent.KEYCODE_VOLUME_DOWN,
            KeyEvent.KEYCODE_POWER,
        )
        if (keyCode in stopKeys) {
            bridge?.webView?.evaluateJavascript(
                "window.__youMuslimStopAdhan && window.__youMuslimStopAdhan()",
                null,
            )
        }
        return super.onKeyDown(keyCode, event)
    }
}
