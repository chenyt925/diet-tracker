package com.diet.catwallpaper

import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.ActiveCaloriesBurnedRecord
import androidx.health.connect.client.records.ExerciseSegment
import androidx.health.connect.client.records.ExerciseSessionRecord
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.request.AggregateRequest
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.net.HttpURLConnection
import java.net.URL
import java.time.Duration
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.concurrent.atomic.AtomicBoolean

object HealthSyncManager {
    private const val KEY_LAST_SYNC_AT = "hc_last_sync_at"
    private const val KEY_LAST_SYNC_MSG = "hc_last_sync_msg"
    private const val AUTO_SYNC_INTERVAL_MS = 30L * 60L * 1000L

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val syncing = AtomicBoolean(false)
    private val dateFmt = DateTimeFormatter.ISO_LOCAL_DATE

    @JvmField
    val PERMISSIONS: Set<String> = setOf(
        HealthPermission.getReadPermission(StepsRecord::class),
        HealthPermission.getReadPermission(ActiveCaloriesBurnedRecord::class),
        HealthPermission.getReadPermission(ExerciseSessionRecord::class)
    )

    @JvmStatic
    fun sdkStatus(context: Context): Int {
        return HealthConnectClient.getSdkStatus(context, "com.google.android.apps.healthdata")
    }

    @JvmStatic
    fun isAvailable(context: Context): Boolean {
        return sdkStatus(context) == HealthConnectClient.SDK_AVAILABLE
    }

    @JvmStatic
    fun openInstallPage(context: Context) {
        val intent = Intent(Intent.ACTION_VIEW).apply {
            data = Uri.parse("market://details?id=com.google.android.apps.healthdata")
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        try {
            context.startActivity(intent)
        } catch (_: Exception) {
            context.startActivity(Intent(Intent.ACTION_VIEW).apply {
                data = Uri.parse("https://play.google.com/store/apps/details?id=com.google.android.apps.healthdata")
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            })
        }
    }

    @JvmStatic
    fun lastSyncMessage(context: Context): String {
        val prefs = context.getSharedPreferences(MainActivity.PREFS_NAME, Context.MODE_PRIVATE)
        return prefs.getString(KEY_LAST_SYNC_MSG, "尚未同步") ?: "尚未同步"
    }

    interface Callback {
        fun onResult(ok: Boolean, message: String)
    }

    interface PermissionCallback {
        fun onResult(granted: Boolean)
    }

    @JvmStatic
    fun checkPermissions(context: Context, cb: PermissionCallback) {
        if (!isAvailable(context)) {
            cb.onResult(false)
            return
        }
        scope.launch {
            val granted = try {
                val client = HealthConnectClient.getOrCreate(context)
                client.permissionController.getGrantedPermissions().containsAll(PERMISSIONS)
            } catch (_: Throwable) {
                false
            }
            launch(Dispatchers.Main) { cb.onResult(granted) }
        }
    }

    @JvmStatic
    fun syncDays(context: Context, days: Int, cb: Callback?) {
        val appCtx = context.applicationContext
        if (!isAvailable(appCtx)) {
            cb?.onResult(false, "裝置尚未安裝或啟用 Health Connect")
            return
        }
        val prefs = appCtx.getSharedPreferences(MainActivity.PREFS_NAME, Context.MODE_PRIVATE)
        val gasUrl = prefs.getString(MainActivity.KEY_GAS_URL, "")?.trim().orEmpty()
        val gasToken = prefs.getString(MainActivity.KEY_GAS_TOKEN, "")?.trim().orEmpty()
        if (gasUrl.isEmpty() || gasToken.isEmpty()) {
            cb?.onResult(false, "請先填寫上方 GAS 網址與 Token")
            return
        }
        if (!syncing.compareAndSet(false, true)) {
            cb?.onResult(false, "同步進行中，請稍候")
            return
        }

        scope.launch {
            var ok = false
            var msg: String
            try {
                val client = HealthConnectClient.getOrCreate(appCtx)
                val granted = client.permissionController.getGrantedPermissions()
                if (!granted.containsAll(PERMISSIONS)) {
                    throw IllegalStateException("尚未授權 Health Connect 讀取權限")
                }

                val zone = ZoneId.systemDefault()
                val today = LocalDate.now(zone)
                val items = JSONArray()
                var todaySteps = 0L
                var todayKcal = 0L
                var todayMin = 0L

                for (offset in (days - 1) downTo 0) {
                    val day = today.minusDays(offset.toLong())
                    val start: Instant = day.atStartOfDay(zone).toInstant()
                    val end: Instant = day.plusDays(1).atStartOfDay(zone).toInstant()
                    val range = TimeRangeFilter.between(start, end)

                    val agg = client.aggregate(
                        AggregateRequest(
                            metrics = setOf(
                                StepsRecord.COUNT_TOTAL,
                                ActiveCaloriesBurnedRecord.ACTIVE_CALORIES_TOTAL
                            ),
                            timeRangeFilter = range
                        )
                    )
                    val steps = agg[StepsRecord.COUNT_TOTAL] ?: 0L
                    val activeKcal = Math.round(agg[ActiveCaloriesBurnedRecord.ACTIVE_CALORIES_TOTAL]?.inKilocalories ?: 0.0)

                    val exResp = client.readRecords(
                        ReadRecordsRequest(
                            recordType = ExerciseSessionRecord::class,
                            timeRangeFilter = range
                        )
                    )
                    val exArr = JSONArray()
                    var totalMin = 0L
                    for (rec in exResp.records) {
                        val mins = Math.max(1L, activeMinutesOf(rec))
                        totalMin += mins
                        val title = rec.title?.takeIf { it.isNotBlank() } ?: exerciseTypeName(rec.exerciseType)
                        exArr.put(JSONObject().apply {
                            put("name", title)
                            put("minutes", mins)
                        })
                    }

                    val item = JSONObject().apply {
                        put("date", day.format(dateFmt))
                        put("steps", steps)
                        put("active_kcal", activeKcal)
                        put("exercise_minutes", totalMin)
                        put("exercises", exArr)
                    }
                    items.put(item)
                    if (offset == 0) {
                        todaySteps = steps
                        todayKcal = activeKcal
                        todayMin = totalMin
                    }
                }

                val body = JSONObject().apply {
                    put("token", gasToken)
                    put("action", "activity_upsert")
                    put("payload", JSONObject().apply { put("items", items) })
                }
                val respText = postToGas(gasUrl, body.toString())
                val respJson = JSONObject(respText)
                if (!respJson.optBoolean("ok", false)) {
                    throw RuntimeException(respJson.optString("error", "GAS 寫入失敗"))
                }

                val now = System.currentTimeMillis()
                val hm = java.text.SimpleDateFormat("MM/dd HH:mm", java.util.Locale.TAIWAN).format(java.util.Date(now))
                msg = "上次同步：$hm（今日 ${todaySteps} 步 / ${todayKcal} kcal / ${todayMin} 分）"
                prefs.edit()
                    .putLong(KEY_LAST_SYNC_AT, now)
                    .putString(KEY_LAST_SYNC_MSG, msg)
                    .apply()
                ok = true
            } catch (t: Throwable) {
                msg = "同步失敗：${t.message ?: t.javaClass.simpleName}"
            } finally {
                syncing.set(false)
            }
            if (cb != null) {
                launch(Dispatchers.Main) { cb.onResult(ok, msg) }
            }
        }
    }

    @JvmStatic
    fun autoSyncTodayIfDue(context: Context) {
        val appCtx = context.applicationContext
        val prefs = appCtx.getSharedPreferences(MainActivity.PREFS_NAME, Context.MODE_PRIVATE)
        val last = prefs.getLong(KEY_LAST_SYNC_AT, 0L)
        if (System.currentTimeMillis() - last < AUTO_SYNC_INTERVAL_MS) return
        val gasUrl = prefs.getString(MainActivity.KEY_GAS_URL, "")?.trim().orEmpty()
        val gasToken = prefs.getString(MainActivity.KEY_GAS_TOKEN, "")?.trim().orEmpty()
        if (gasUrl.isEmpty() || gasToken.isEmpty()) return
        if (!isAvailable(appCtx)) return
        syncDays(appCtx, 1, null)
    }

    private fun postToGas(urlStr: String, jsonBody: String): String {
        val conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            connectTimeout = 15000
            readTimeout = 20000
            doOutput = true
            instanceFollowRedirects = false
            setRequestProperty("Content-Type", "text/plain;charset=utf-8")
        }
        conn.outputStream.use { it.write(jsonBody.toByteArray(Charsets.UTF_8)) }
        var code = conn.responseCode
        var finalConn = conn
        if (code in 301..303 || code == 307 || code == 308) {
            val loc = conn.getHeaderField("Location")
            conn.disconnect()
            if (loc.isNullOrEmpty()) throw RuntimeException("HTTP $code 缺少重導向網址")
            finalConn = (URL(loc).openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                connectTimeout = 15000
                readTimeout = 20000
            }
            code = finalConn.responseCode
        }
        val stream = if (code in 200..299) finalConn.inputStream else finalConn.errorStream
        val text = stream?.use { BufferedReader(InputStreamReader(it, Charsets.UTF_8)).readText() }.orEmpty()
        finalConn.disconnect()
        if (code !in 200..299) throw RuntimeException("HTTP $code")
        return text
    }

    /** 優先以 ExerciseSegment 扣除 PAUSE / REST 計算實際運動時間；若無分段資料則退回 startTime~endTime */
    private fun activeMinutesOf(rec: ExerciseSessionRecord): Long {
        val segs = rec.segments
        if (segs.isNotEmpty()) {
            var activeSec = 0L
            for (seg in segs) {
                if (seg.segmentType == ExerciseSegment.EXERCISE_SEGMENT_TYPE_PAUSE ||
                    seg.segmentType == ExerciseSegment.EXERCISE_SEGMENT_TYPE_REST
                ) {
                    continue
                }
                val d = Duration.between(seg.startTime, seg.endTime).seconds
                if (d > 0) activeSec += d
            }
            if (activeSec > 0) return activeSec / 60L
        }
        return Duration.between(rec.startTime, rec.endTime).toMinutes()
    }

    private fun exerciseTypeName(type: Int): String = when (type) {
        ExerciseSessionRecord.EXERCISE_TYPE_WALKING -> "健走"
        ExerciseSessionRecord.EXERCISE_TYPE_RUNNING,
        ExerciseSessionRecord.EXERCISE_TYPE_RUNNING_TREADMILL -> "跑步"
        ExerciseSessionRecord.EXERCISE_TYPE_BIKING,
        ExerciseSessionRecord.EXERCISE_TYPE_BIKING_STATIONARY -> "騎車"
        ExerciseSessionRecord.EXERCISE_TYPE_STRENGTH_TRAINING,
        ExerciseSessionRecord.EXERCISE_TYPE_WEIGHTLIFTING -> "重訓"
        ExerciseSessionRecord.EXERCISE_TYPE_SWIMMING_OPEN_WATER,
        ExerciseSessionRecord.EXERCISE_TYPE_SWIMMING_POOL -> "游泳"
        ExerciseSessionRecord.EXERCISE_TYPE_YOGA -> "瑜珈"
        ExerciseSessionRecord.EXERCISE_TYPE_PILATES -> "皮拉提斯"
        ExerciseSessionRecord.EXERCISE_TYPE_HIKING -> "登山"
        ExerciseSessionRecord.EXERCISE_TYPE_BADMINTON -> "羽球"
        ExerciseSessionRecord.EXERCISE_TYPE_TENNIS -> "網球"
        ExerciseSessionRecord.EXERCISE_TYPE_BASKETBALL -> "籃球"
        ExerciseSessionRecord.EXERCISE_TYPE_HIGH_INTENSITY_INTERVAL_TRAINING -> "間歇訓練"
        ExerciseSessionRecord.EXERCISE_TYPE_ELLIPTICAL -> "滑步機"
        ExerciseSessionRecord.EXERCISE_TYPE_STAIR_CLIMBING,
        ExerciseSessionRecord.EXERCISE_TYPE_STAIR_CLIMBING_MACHINE -> "爬樓梯"
        ExerciseSessionRecord.EXERCISE_TYPE_ROWING,
        ExerciseSessionRecord.EXERCISE_TYPE_ROWING_MACHINE -> "划船"
        ExerciseSessionRecord.EXERCISE_TYPE_CALISTHENICS -> "徒手訓練"
        ExerciseSessionRecord.EXERCISE_TYPE_STRETCHING -> "伸展"
        else -> "運動"
    }
}
