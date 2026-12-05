package expo.modules.carfindforeground

import android.content.Intent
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
  }
}
