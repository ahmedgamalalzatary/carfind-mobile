package expo.modules.carfindforeground

import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.MediaPlayer
import android.os.Build
import androidx.core.content.ContextCompat
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class CarfindForegroundModule : Module() {
  private var alarm: MediaPlayer? = null

  @Synchronized
  private fun stopAlarm() {
    val player = alarm ?: return
    alarm = null
    try {
      player.stop()
    } catch (_: IllegalStateException) {
      // It had already ended.
    }
    player.release()
  }

  /** On the alarm channel: heard with the ringer silent and the media volume down. Takes no audio focus, so listening goes on. */
  @Synchronized
  private fun playAlarm(context: Context): Boolean {
    stopAlarm()
    val audio = context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager ?: return false
    val attributes = AudioAttributes.Builder()
      .setUsage(AudioAttributes.USAGE_ALARM)
      .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
      .build()
    val player = MediaPlayer.create(context, R.raw.wanted_alert, attributes, audio.generateAudioSessionId()) ?: return false
    alarm = player
    player.start()
    return true
  }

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

    /** The wanted-plate voice; false when it cannot play here. */
    Function("playAlarm") {
      val context = appContext.reactContext ?: return@Function false
      try {
        playAlarm(context)
      } catch (_: Exception) {
        false
      }
    }

    Function("stopAlarm") {
      stopAlarm()
    }

    OnDestroy {
      stopAlarm()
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
