package com.jarvisverde.app.triggers

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.bluetooth.BluetoothDevice
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import com.jarvisverde.app.MainActivity
import com.jarvisverde.app.R

/**
 * Al conectarse un dispositivo Bluetooth configurado, publica una notificación para que el usuario
 * toque y active la rutina. No abre pantallas por su cuenta (Android lo restringe y no es transparente).
 */
class BluetoothTriggerReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != BluetoothDevice.ACTION_ACL_CONNECTED) return
        if (Build.VERSION.SDK_INT >= 31 &&
            ContextCompat.checkSelfPermission(context, Manifest.permission.BLUETOOTH_CONNECT) != PackageManager.PERMISSION_GRANTED
        ) return
        val device: BluetoothDevice? = if (Build.VERSION.SDK_INT >= 33) {
            intent.getParcelableExtra(BluetoothDevice.EXTRA_DEVICE, BluetoothDevice::class.java)
        } else {
            @Suppress("DEPRECATION") intent.getParcelableExtra(BluetoothDevice.EXTRA_DEVICE)
        }
        val name = runCatching { device?.name }.getOrNull().orEmpty()
        val trigger = runCatching { BluetoothTriggerStore(context).match(name) }.getOrElse { error ->
            android.util.Log.e("JarvisBluetooth", "No se pudieron leer las automatizaciones cifradas.", error)
            return
        } ?: return
        post(context, name, trigger)
    }

    private fun post(context: Context, deviceName: String, trigger: BluetoothTriggerStore.Trigger) {
        if (Build.VERSION.SDK_INT >= 33 &&
            ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) return
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CHANNEL_ID) == null) {
            nm.createNotificationChannel(NotificationChannel(CHANNEL_ID, "Automatizaciones de JARVIS", NotificationManager.IMPORTANCE_DEFAULT))
        }
        val open = PendingIntent.getActivity(
            context, trigger.id.hashCode(),
            Intent(context, MainActivity::class.java)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
                .putExtra(MainActivity.EXTRA_TRIGGER_ROUTINE, trigger.routine),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val n = NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_jarvis)
            .setContentTitle("$deviceName conectado")
            .setContentText("Tocá para activar la rutina «${trigger.routine}».")
            .setAutoCancel(true)
            .setContentIntent(open)
            .build()
        nm.notify(("bt" + trigger.id).hashCode(), n)
    }

    companion object { const val CHANNEL_ID = "jarvis_automatizaciones" }
}
