package expo.modules.carfindforeground

import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.media.AudioManager
import android.os.Build
import androidx.core.content.ContextCompat
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class CarfindForegroundModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("CarfindForeground")

    /** Shows the ongoing notification and keeps the app alive in the background. */
    Function("start") { title: String, text: String ->
      val context = appContext.reactContext ?: return@Function false
      val intent = Intent(context, LiveCheckService::class.java)
        .putExtra(LiveCheckService.EXTRA_TITLE, title)
        .putExtra(LiveCheckService.EXTRA_TEXT, text)
      ContextCompat.startForegroundService(context, intent)
      true
    }

    Function("stop") {
      val context = appContext.reactContext ?: return@Function false
      context.stopService(Intent(context, LiveCheckService::class.java))
    }

    /** The high-importance channel push notifications arrive on (Android 8+); creating it again is harmless. */
    Function("ensureChannel") { id: String, name: String ->
      val context = appContext.reactContext ?: return@Function false
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return@Function true
      val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return@Function false
      manager.createNotificationChannel(NotificationChannel(id, name, NotificationManager.IMPORTANCE_HIGH))
      true
    }

    /** A call is ringing or connected (phone or VoIP), read from the audio mode: no permission needed. */
    Function("isInCall") {
      val context = appContext.reactContext ?: return@Function false
      val audio = context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager ?: return@Function false
      when (audio.mode) {
        AudioManager.MODE_RINGTONE, AudioManager.MODE_IN_CALL, AudioManager.MODE_IN_COMMUNICATION -> true
        else -> false
      }
    }
  }
}
