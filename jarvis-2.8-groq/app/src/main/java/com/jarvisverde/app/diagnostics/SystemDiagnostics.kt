package com.jarvisverde.app.diagnostics

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.BatteryManager
import android.os.Build
import android.speech.SpeechRecognizer
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import org.json.JSONObject

object SystemDiagnostics {
    fun collect(context: Context, secureData: Boolean, groqConfigured: Boolean): JSONObject {
        val app = context.applicationContext
        val batteryIntent = app.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
        val level = batteryIntent?.getIntExtra(BatteryManager.EXTRA_LEVEL, -1) ?: -1
        val scale = batteryIntent?.getIntExtra(BatteryManager.EXTRA_SCALE, -1) ?: -1
        val battery = if (level >= 0 && scale > 0) (level * 100 / scale) else JSONObject.NULL
        val plugged = batteryIntent?.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) ?: 0
        val chargingStatus = batteryIntent?.getIntExtra(BatteryManager.EXTRA_STATUS, -1) ?: -1
        val charging = plugged != 0 || chargingStatus == BatteryManager.BATTERY_STATUS_CHARGING || chargingStatus == BatteryManager.BATTERY_STATUS_FULL

        val connectivity = app.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
        val network = connectivity.activeNetwork
        val capabilities = network?.let(connectivity::getNetworkCapabilities)
        val online = capabilities?.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) == true &&
            capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)

        val versionInfo = app.packageManager.getPackageInfo(app.packageName, 0)
        @Suppress("DEPRECATION")
        val legacyVersionCode = versionInfo.versionCode.toLong()
        val versionCode = if (Build.VERSION.SDK_INT >= 28) versionInfo.longVersionCode else legacyVersionCode
        val notificationsAllowed = NotificationManagerCompat.from(app).areNotificationsEnabled()
        val microphoneAllowed = ContextCompat.checkSelfPermission(app, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED

        return JSONObject()
            .put("platform", "android-native")
            .put("sdk", Build.VERSION.SDK_INT)
            .put("versionName", versionInfo.versionName ?: "unknown")
            .put("versionCode", versionCode)
            .put("battery", battery)
            .put("charging", charging)
            .put("online", online)
            .put("metered", connectivity.isActiveNetworkMetered)
            .put("micGranted", microphoneAllowed)
            .put("notificationsGranted", notificationsAllowed)
            .put("webNotifications", false)
            .put("groqConfigured", groqConfigured)
            .put("secureData", secureData)
            .put("screenCaptureSupported", true)
            .put("wakeSupported", SpeechRecognizer.isRecognitionAvailable(app))
    }
}
