package expo.modules.carfindforeground

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.location.LocationManager
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import androidx.core.location.LocationManagerCompat

/**
 * A foreground service with an ongoing notification. While it runs, Android keeps the app process
 * alive with the screen locked, so the microphone stream and the GPS keep going. It does no work
 * itself: the audio and location code stays in JavaScript.
 */
class LiveCheckService : Service() {
  override fun onBind(intent: Intent?): IBinder? = null

  override fun onCreate() {
    super.onCreate()
    running = true
  }

  override fun onDestroy() {
    running = false
    super.onDestroy()
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val title = intent?.getStringExtra(EXTRA_TITLE) ?: "Rasd"
    val text = intent?.getStringExtra(EXTRA_TEXT) ?: ""
    createChannel()

    val launch = packageManager.getLaunchIntentForPackage(packageName)
    val tap = launch?.let {
      PendingIntent.getActivity(this, 0, it, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    }
    val notification = NotificationCompat.Builder(this, CHANNEL_ID)
      .setContentTitle(title)
      .setContentText(text)
      .setSmallIcon(applicationInfo.icon)
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setCategory(NotificationCompat.CATEGORY_SERVICE)
      .setContentIntent(tap)
      .build()

    try {
      ServiceCompat.startForeground(this, NOTIFICATION_ID, notification, serviceTypes(withLocation = canUseLocation()))
    } catch (error: Exception) {
      // Android refused a type (e.g. location switched off just now): keep the microphone, or give up quietly.
      try {
        ServiceCompat.startForeground(this, NOTIFICATION_ID, notification, serviceTypes(withLocation = false))
      } catch (again: Exception) {
        stopSelf()
      }
    }
    return START_NOT_STICKY
  }

  /**
   * Location from Android 10 (when the service types began), microphone from Android 11 (its type's
   * first version). Location only when allowed and switched on: Android refuses the type otherwise.
   */
  private fun serviceTypes(withLocation: Boolean): Int {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return 0
    var types = 0
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) types = types or ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE
    if (withLocation) types = types or ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION
    return types
  }

  private fun canUseLocation(): Boolean {
    val fine = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION)
    val coarse = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_COARSE_LOCATION)
    if (fine != PackageManager.PERMISSION_GRANTED && coarse != PackageManager.PERMISSION_GRANTED) return false
    val manager = getSystemService(LocationManager::class.java) ?: return false
    return LocationManagerCompat.isLocationEnabled(manager)
  }

  private fun createChannel() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val manager = getSystemService(NotificationManager::class.java) ?: return
    if (manager.getNotificationChannel(CHANNEL_ID) != null) return
    val channel = NotificationChannel(CHANNEL_ID, "التشييك المباشر", NotificationManager.IMPORTANCE_LOW)
    channel.setShowBadge(false)
    manager.createNotificationChannel(channel)
  }

  companion object {
    /** Alive now (live-check diagnostics: Android or the phone maker may kill it while the screen is locked). */
    @Volatile var running = false
    const val CHANNEL_ID = "carfind-live-check"
    const val NOTIFICATION_ID = 4107
    const val EXTRA_TITLE = "title"
    const val EXTRA_TEXT = "text"
  }
}
