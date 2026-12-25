package com.jarvisverde.app.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews
import com.jarvisverde.app.MainActivity
import com.jarvisverde.app.R

/** La esfera en el inicio: abre JARVIS y pide escuchar (con su confirmación habitual). */
class JarvisWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
        val open = Intent(context, MainActivity::class.java)
            .putExtra(MainActivity.EXTRA_FROM_ASSISTANT, true)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
        val tap = PendingIntent.getActivity(context, 90, open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val views = RemoteViews(context.packageName, R.layout.widget_jarvis)
        views.setOnClickPendingIntent(R.id.widget_orb, tap)
        ids.forEach { manager.updateAppWidget(it, views) }
    }
}
