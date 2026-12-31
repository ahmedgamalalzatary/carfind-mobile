package expo.modules.carfindforeground

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.AudioDeviceInfo
import android.media.AudioManager
import android.media.MediaPlayer
import android.media.MediaRecorder
import android.os.BatteryManager
import android.os.Build
import android.os.PowerManager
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

  private fun diagnostics(context: Context): Map<String, Any?> {
    val audio = context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager
    val power = context.getSystemService(Context.POWER_SERVICE) as? PowerManager
    val out = mutableMapOf<String, Any?>()

    // Our recordings as Android sees them: "silenced" = Android feeds us zeros because a call or another app
    // took the mic (AudioRecordingConfiguration.isClientSilenced, Android 10+).
    var silenced: Boolean? = null
    var recorders = 0
    var source: String? = null
    var device: String? = null
    try {
      val configs = audio?.activeRecordingConfigurations ?: emptyList()
      recorders = configs.size
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        silenced = configs.any { it.isClientSilenced }
        val mine = configs.firstOrNull { !it.isClientSilenced } ?: configs.firstOrNull()
        if (mine != null) {
          source = sourceName(mine.clientAudioSource)
          device = mine.audioDevice?.let { deviceName(it.type) }
        }
      }
    } catch (_: Exception) {
      // Some phones refuse: leave it unknown.
    }
    out["silenced"] = silenced
    out["recorders"] = recorders
    out["source"] = source
    out["device"] = device
    out["mode"] = audio?.let { modeName(it.mode) }

    out["saver"] = power?.isPowerSaveMode ?: false
    out["idle"] = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) power?.isDeviceIdleMode ?: false else false
    out["thermal"] = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) power?.currentThermalStatus else null
    out["batteryExempt"] = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) power?.isIgnoringBatteryOptimizations(context.packageName) else null
    out["screenOn"] = power?.isInteractive

    out["bucket"] = try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
        val usage = context.getSystemService(Context.USAGE_STATS_SERVICE) as? UsageStatsManager
        usage?.appStandbyBucket?.let { bucketName(it) }
      } else null
    } catch (_: Exception) {
      null
    }

    val battery = context.getSystemService(Context.BATTERY_SERVICE) as? BatteryManager
    out["battery"] = battery?.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY)?.takeIf { it in 0..100 }
    out["charging"] = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) battery?.isCharging else null
    out["serviceAlive"] = LiveCheckService.running
    return out
  }

  private fun modeName(mode: Int): String = when (mode) {
    AudioManager.MODE_NORMAL -> "NORMAL"
    AudioManager.MODE_RINGTONE -> "RINGTONE"
    AudioManager.MODE_IN_CALL -> "IN_CALL"
    AudioManager.MODE_IN_COMMUNICATION -> "IN_COMMUNICATION"
    4 -> "CALL_SCREENING"
    5 -> "CALL_REDIRECT"
    6 -> "COMMUNICATION_REDIRECT"
    else -> "MODE_$mode"
  }

  private fun sourceName(source: Int): String = when (source) {
    MediaRecorder.AudioSource.DEFAULT -> "DEFAULT"
    MediaRecorder.AudioSource.MIC -> "MIC"
    MediaRecorder.AudioSource.CAMCORDER -> "CAMCORDER"
    MediaRecorder.AudioSource.VOICE_RECOGNITION -> "VOICE_RECOGNITION"
    MediaRecorder.AudioSource.VOICE_COMMUNICATION -> "VOICE_COMMUNICATION"
    MediaRecorder.AudioSource.UNPROCESSED -> "UNPROCESSED"
    MediaRecorder.AudioSource.VOICE_PERFORMANCE -> "VOICE_PERFORMANCE"
    else -> "SOURCE_$source"
  }

  private fun deviceName(type: Int): String = when (type) {
    AudioDeviceInfo.TYPE_BUILTIN_MIC -> "builtin_mic"
    AudioDeviceInfo.TYPE_BLUETOOTH_SCO -> "bluetooth_sco"
    AudioDeviceInfo.TYPE_WIRED_HEADSET -> "wired_headset"
    AudioDeviceInfo.TYPE_USB_HEADSET -> "usb_headset"
    AudioDeviceInfo.TYPE_USB_DEVICE -> "usb_device"
    AudioDeviceInfo.TYPE_TELEPHONY -> "telephony"
    26 -> "ble_headset"
    else -> "device_$type"
  }

  private fun bucketName(bucket: Int): String = when (bucket) {
    UsageStatsManager.STANDBY_BUCKET_ACTIVE -> "active"
    UsageStatsManager.STANDBY_BUCKET_WORKING_SET -> "working_set"
    UsageStatsManager.STANDBY_BUCKET_FREQUENT -> "frequent"
    UsageStatsManager.STANDBY_BUCKET_RARE -> "rare"
    45 -> "restricted"
    else -> "bucket_$bucket"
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

    /**
     * Live-check diagnostics (2026-12-31): what Android says about the microphone, the app and the power limits,
     * read every second while a session runs. No permission needed for any of it. A value Android does not give
     * on this version is null.
     */
    Function("diagnostics") {
      val context = appContext.reactContext ?: return@Function null
      diagnostics(context)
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
