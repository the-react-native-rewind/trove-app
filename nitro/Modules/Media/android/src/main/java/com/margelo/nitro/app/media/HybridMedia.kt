package com.margelo.nitro.app.media

import android.app.Activity
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.media.AudioAttributes
import android.media.ExifInterface
import android.media.MediaMetadataRetriever
import android.media.SoundPool
import android.net.Uri
import androidx.activity.result.ActivityResultLauncher
import androidx.activity.result.contract.ActivityResultContracts
import com.margelo.nitro.core.Promise
import com.margelo.nitroui.runtime.NitroActivity
import com.margelo.nitroui.runtime.NitroActivityInitializer
import java.io.File
import java.lang.ref.WeakReference
import java.net.HttpURLConnection
import java.net.URL
import java.util.UUID
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

object MediaModule : NitroActivityInitializer {
  internal var activity = WeakReference<NitroActivity>(null)

  override fun onCreate(activity: NitroActivity) {
    this.activity = WeakReference(activity)
  }
}

class HybridMedia : HybridMediaSpec() {
  private var launcher: ActivityResultLauncher<Intent>? = null
  private var soundPool: SoundPool? = null
  private val soundIds = mutableMapOf<String, Int>()
  private val loadedSounds = mutableSetOf<Int>()

  override fun pick(options: PickOptions): Promise<Array<PickedMedia>> {
    val promise = Promise<Array<PickedMedia>>()
    val activity = MediaModule.activity.get()
    if (activity == null || activity.isFinishing) {
      promise.reject(IllegalStateException("No Activity is available to show the photo picker."))
      return promise
    }
    val types =
      when {
        options.images && !options.videos -> arrayOf("image/*")
        options.videos && !options.images -> arrayOf("video/*")
        else -> arrayOf("image/*", "video/*")
      }
    val intent =
      Intent(Intent.ACTION_GET_CONTENT).apply {
        addCategory(Intent.CATEGORY_OPENABLE)
        type = if (types.size == 1) types[0] else "*/*"
        putExtra(Intent.EXTRA_MIME_TYPES, types)
      }
    launcher?.unregister()
    val registered =
      activity.activityResultRegistry.register(
        "app.media.pick.${UUID.randomUUID()}",
        ActivityResultContracts.StartActivityForResult(),
      ) { result ->
        launcher?.unregister()
        launcher = null
        val uri = result.data?.data
        if (result.resultCode != Activity.RESULT_OK || uri == null) {
          promise.resolve(emptyArray())
        } else {
          Thread {
              try {
                promise.resolve(arrayOf(copy(activity, uri, options)))
              } catch (error: Throwable) {
                promise.reject(error)
              }
            }
            .start()
        }
      }
    launcher = registered
    try {
      registered.launch(intent)
    } catch (error: Throwable) {
      registered.unregister()
      launcher = null
      promise.reject(error)
    }
    return promise
  }

  /** Copies what was picked into the cache: an image as a JPEG no larger than asked, a video as it is. */
  private fun copy(activity: Activity, uri: Uri, options: PickOptions): PickedMedia {
    val resolver = activity.contentResolver
    val mimeType = resolver.getType(uri) ?: "image/jpeg"
    if (mimeType.startsWith("video/")) {
      val extension = if (mimeType == "video/quicktime") "mov" else "mp4"
      val file = File(activity.cacheDir, "${UUID.randomUUID()}.$extension")
      resolver.openInputStream(uri).use { input ->
        requireNotNull(input) { "The video could not be read." }
        file.outputStream().use { output -> input.copyTo(output) }
      }
      var width = 0.0
      var height = 0.0
      val retriever = MediaMetadataRetriever()
      try {
        retriever.setDataSource(file.absolutePath)
        val w = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH)?.toDoubleOrNull() ?: 0.0
        val h = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT)?.toDoubleOrNull() ?: 0.0
        val rotation = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_ROTATION)?.toIntOrNull() ?: 0
        val sideways = rotation == 90 || rotation == 270
        width = if (sideways) h else w
        height = if (sideways) w else h
      } catch (_: Throwable) {
        // The size is only a hint.
      } finally {
        retriever.release()
      }
      return PickedMedia(Uri.fromFile(file).toString(), MediaKind.VIDEO, width, height, if (extension == "mov") "video/quicktime" else "video/mp4")
    }

    val longest = max(1.0, options.maxDimension)
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    resolver.openInputStream(uri).use { BitmapFactory.decodeStream(it, null, bounds) }
    var sample = 1
    while (max(bounds.outWidth, bounds.outHeight) / (sample * 2) >= longest) sample *= 2
    val decode = BitmapFactory.Options().apply { inSampleSize = sample }
    var bitmap =
      resolver.openInputStream(uri).use { BitmapFactory.decodeStream(it, null, decode) }
        ?: throw IllegalStateException("The photo could not be read.")

    val orientation =
      try {
        resolver.openInputStream(uri).use { stream ->
          if (stream == null) ExifInterface.ORIENTATION_NORMAL
          else ExifInterface(stream).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)
        }
      } catch (_: Throwable) {
        ExifInterface.ORIENTATION_NORMAL
      }
    val matrix = Matrix()
    when (orientation) {
      ExifInterface.ORIENTATION_ROTATE_90 -> matrix.postRotate(90f)
      ExifInterface.ORIENTATION_ROTATE_180 -> matrix.postRotate(180f)
      ExifInterface.ORIENTATION_ROTATE_270 -> matrix.postRotate(270f)
    }
    val scale = min(1.0, longest / max(bitmap.width, bitmap.height)).toFloat()
    if (scale < 1f) matrix.postScale(scale, scale)
    if (!matrix.isIdentity) {
      bitmap = Bitmap.createBitmap(bitmap, 0, 0, bitmap.width, bitmap.height, matrix, true)
    }
    if (options.square && bitmap.width != bitmap.height) {
      val side = min(bitmap.width, bitmap.height)
      bitmap = Bitmap.createBitmap(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side)
    }
    val quality = (options.quality.coerceIn(0.1, 1.0) * 100).roundToInt()
    val file = File(activity.cacheDir, "${UUID.randomUUID()}.jpg")
    file.outputStream().use { bitmap.compress(Bitmap.CompressFormat.JPEG, quality, it) }
    return PickedMedia(Uri.fromFile(file).toString(), MediaKind.IMAGE, bitmap.width.toDouble(), bitmap.height.toDouble(), "image/jpeg")
  }

  override fun upload(fileUri: String, url: String, headers: Map<String, String>): Promise<UploadResult> {
    val promise = Promise<UploadResult>()
    Thread {
        try {
          val path = Uri.parse(fileUri).path ?: fileUri
          val file = File(path)
          val connection = URL(url).openConnection() as HttpURLConnection
          try {
            connection.requestMethod = "POST"
            connection.doOutput = true
            connection.connectTimeout = 30_000
            connection.readTimeout = 120_000
            for ((name, value) in headers) connection.setRequestProperty(name, value)
            connection.setFixedLengthStreamingMode(file.length())
            file.inputStream().use { input -> connection.outputStream.use { output -> input.copyTo(output) } }
            val status = connection.responseCode
            val stream = if (status >= 400) connection.errorStream else connection.inputStream
            val body = stream?.bufferedReader()?.use { it.readText() } ?: ""
            promise.resolve(UploadResult(status.toDouble(), body))
          } finally {
            connection.disconnect()
          }
        } catch (error: Throwable) {
          promise.reject(error)
        }
      }
      .start()
    return promise
  }

  // Hands the video to the device's own player.
  override fun playVideo(url: String) {
    val activity = MediaModule.activity.get() ?: return
    try {
      activity.startActivity(Intent(Intent.ACTION_VIEW).setDataAndType(Uri.parse(url), "video/*"))
    } catch (_: Throwable) {
      try {
        activity.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
      } catch (_: Throwable) {
        // Nothing on the device can open it.
      }
    }
  }

  private fun pool(): SoundPool {
    soundPool?.let { return it }
    val attributes =
      AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_ASSISTANCE_SONIFICATION)
        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
        .build()
    val created = SoundPool.Builder().setMaxStreams(2).setAudioAttributes(attributes).build()
    created.setOnLoadCompleteListener { _, sampleId, status ->
      if (status == 0) synchronized(loadedSounds) { loadedSounds.add(sampleId) }
    }
    soundPool = created
    return created
  }

  /** Bundled sounds live in res/raw, named like the file with underscores. */
  private fun soundId(name: String): Int? {
    soundIds[name]?.let { return it }
    val activity = MediaModule.activity.get() ?: return null
    val resource = name.substringBeforeLast('.').replace('-', '_').lowercase()
    val identifier = activity.resources.getIdentifier(resource, "raw", activity.packageName)
    if (identifier == 0) return null
    val id = pool().load(activity, identifier, 1)
    soundIds[name] = id
    return id
  }

  override fun loadSound(name: String) {
    soundId(name)
  }

  override fun playSound(name: String, rate: Double) {
    val id = soundId(name) ?: return
    val ready = synchronized(loadedSounds) { id in loadedSounds }
    if (!ready) return
    // SoundPool changes pitch with rate, and accepts 0.5 to 2.
    pool().play(id, 1f, 1f, 1, 0, rate.coerceIn(0.5, 2.0).toFloat())
  }

  companion object : HybridMediaSpec.Companion {
    override fun constructor() = HybridMedia()
  }
}
