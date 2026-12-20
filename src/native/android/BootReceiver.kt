package com.youmuslim.app

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/**
 * YouMuslim — after a device reboot, safely trigger reschedule path when allowed.
 * Wrapped in runCatching so Android 10–15 background launch restrictions never crash.
 */
class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != Intent.ACTION_BOOT_COMPLETED) return
        runCatching {
            val launch = context.packageManager.getLaunchIntentForPackage(context.packageName)
            launch?.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            if (launch != null) context.startActivity(launch)
        }
    }
}
