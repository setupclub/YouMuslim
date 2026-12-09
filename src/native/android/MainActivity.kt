package com.youmuslim.app

import android.view.KeyEvent
import com.getcapacitor.BridgeActivity

/**
 * You Muslim — MainActivity additions.
 *
 * Hardware-key stop: while the Adhan is playing, ONE press of
 * Volume Up, Volume Down or Power stops it (user requirement).
 * Place this file at android/app/src/main/java/com/youmuslim/app/MainActivity.kt
 * (replacing the generated stub, keeping the package/class name).
 */
class MainActivity : BridgeActivity() {

    override fun onKeyDown(keyCode: Int, event: KeyEvent?): Boolean {
        val stopKeys = intArrayOf(
            KeyEvent.KEYCODE_VOLUME_UP,
            KeyEvent.KEYCODE_VOLUME_DOWN,
            KeyEvent.KEYCODE_POWER,
        )
        if (keyCode in stopKeys && AdhanService.isPlaying) {
            AdhanService.stop(this)
            // Also stop any foreground (WebView) playback in the TS layer.
            bridge.webView?.evaluateJavascript(
                "window.__youMuslimStopAdhan && window.__youMuslimStopAdhan()",
                null,
            )
            // Consume the event: the press stops the Adhan instead of
            // changing the volume / turning the screen off.
            return true
        }
        return super.onKeyDown(keyCode, event)
    }
}
