package expo.modules.carfindforeground

import android.content.Context
import android.content.Intent
import android.media.AudioManager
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
