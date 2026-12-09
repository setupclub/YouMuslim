package com.youmuslim.app

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/**
 * You Muslim — after a reboot, exact alarms do not survive.
 * This receiver re-opens the scheduling path: it launches the app process
 * so the TS layer (adhanScheduler.scheduleAdhan) re-fetches today's
 * GPS-based prayer times and re-schedules the 5 Adhan alarms.
 * If you later move scheduling fully native, do that work here instead.
 */
class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != Intent.ACTION_BOOT_COMPLETED) return
        val launch = context.packageManager.getLaunchIntentForPackage(context.packageName)
        launch?.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        if (launch != null) context.startActivity(launch)
    }
}
