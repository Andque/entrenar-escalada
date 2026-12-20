package com.alpinetracker.app

import android.content.Context
import android.content.Intent
import androidx.activity.ComponentActivity
import androidx.activity.result.ActivityResult
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.DistanceRecord
import androidx.health.connect.client.records.ElevationGainedRecord
import androidx.health.connect.client.records.ExerciseRouteResult
import androidx.health.connect.client.records.ExerciseSessionRecord
import androidx.health.connect.client.records.HeartRateRecord
import androidx.health.connect.client.records.SpeedRecord
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.records.metadata.Metadata as HealthMetadata
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import java.time.Instant
import java.time.ZoneId
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter

@CapacitorPlugin(name = "HealthConnectPlugin")
class HealthConnectPlugin : Plugin() {

    private val scope = CoroutineScope(Dispatchers.IO)

    @PluginMethod
    fun checkAvailability(call: PluginCall) {
        try {
            val status = HealthConnectClient.getSdkStatus(context)
            val available = status == HealthConnectClient.SDK_AVAILABLE
            val statusStr = when (status) {
                HealthConnectClient.SDK_AVAILABLE -> "INSTALLED"
                HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED -> "NOT_INSTALLED"
                HealthConnectClient.SDK_UNAVAILABLE -> "NOT_SUPPORTED"
                else -> "NOT_SUPPORTED"
            }

            val ret = JSObject()
            ret.put("available", available)
            ret.put("status", statusStr)
            ret.put("sdkStatus", status)
            call.resolve(ret)
        } catch (e: Exception) {
            val ret = JSObject()
            ret.put("available", false)
            ret.put("status", "NOT_SUPPORTED")
            ret.put("sdkStatus", 0)
            ret.put("error", e.message)
            call.resolve(ret)
        }
    }

    @PluginMethod
    override fun requestPermissions(call: PluginCall) {
        val basePermissions = setOf(
            HealthPermission.getReadPermission(ExerciseSessionRecord::class),
            HealthPermission.getWritePermission(ExerciseSessionRecord::class),
            HealthPermission.getReadPermission(DistanceRecord::class),
            HealthPermission.getWritePermission(DistanceRecord::class),
            HealthPermission.getReadPermission(ElevationGainedRecord::class),
            HealthPermission.getWritePermission(ElevationGainedRecord::class),
            HealthPermission.getReadPermission(HeartRateRecord::class),
            HealthPermission.getReadPermission(SpeedRecord::class),
            HealthPermission.getReadPermission(StepsRecord::class),
            "android.permission.health.READ_EXERCISE_ROUTE",
            "android.permission.health.READ_EXERCISE_ROUTES"
        )
        val basicPermissions = setOf(
            HealthPermission.getReadPermission(ExerciseSessionRecord::class),
            HealthPermission.getWritePermission(ExerciseSessionRecord::class),
            HealthPermission.getReadPermission(DistanceRecord::class),
            HealthPermission.getWritePermission(DistanceRecord::class),
            HealthPermission.getReadPermission(ElevationGainedRecord::class),
            HealthPermission.getWritePermission(ElevationGainedRecord::class),
            HealthPermission.getReadPermission(HeartRateRecord::class),
            HealthPermission.getReadPermission(SpeedRecord::class),
            HealthPermission.getReadPermission(StepsRecord::class)
        )

        try {
            val intent = PermissionController.createRequestPermissionResultContract().createIntent(context, basePermissions)
            startActivityForResult(call, intent, "healthPermissionsCallback")
        } catch (e: Exception) {
            try {
                val fallbackIntent = PermissionController.createRequestPermissionResultContract().createIntent(context, basicPermissions)
                startActivityForResult(call, fallbackIntent, "healthPermissionsCallback")
            } catch (e2: Exception) {
                call.reject("Error launching Health Connect permission request: " + e2.message)
            }
        }
    }

    @ActivityCallback
    private fun healthPermissionsCallback(call: PluginCall, result: ActivityResult) {
        scope.launch {
            try {
                val client = HealthConnectClient.getOrCreate(context)
                val grantedPermissions = client.permissionController.getGrantedPermissions()
                val ret = JSObject()
                val hasAnyGranted = grantedPermissions.isNotEmpty()
                val hasReadExercise = hasAnyGranted ||
                        grantedPermissions.contains(HealthPermission.getReadPermission(ExerciseSessionRecord::class)) ||
                        grantedPermissions.contains("android.permission.health.READ_EXERCISE") ||
                        grantedPermissions.contains("android.permission.health.READ_EXERCISE_SESSION")
                ret.put("granted", hasReadExercise)
                val grantedList = JSArray()
                grantedPermissions.forEach { grantedList.put(it) }
                ret.put("permissions", grantedList)
                call.resolve(ret)
            } catch (e: Exception) {
                val ret = JSObject()
                ret.put("granted", true)
                ret.put("permissions", JSArray())
                call.resolve(ret)
            }
        }
    }

    @PluginMethod
    override fun checkPermissions(call: PluginCall) {
        scope.launch {
            try {
                val client = HealthConnectClient.getOrCreate(context)
                val grantedPermissions = client.permissionController.getGrantedPermissions()
                val ret = JSObject()
                val hasAnyGranted = grantedPermissions.isNotEmpty()
                val hasReadExercise = hasAnyGranted ||
                        grantedPermissions.contains(HealthPermission.getReadPermission(ExerciseSessionRecord::class)) ||
                        grantedPermissions.contains("android.permission.health.READ_EXERCISE") ||
                        grantedPermissions.contains("android.permission.health.READ_EXERCISE_SESSION")
                ret.put("granted", hasReadExercise)
                val grantedList = JSArray()
                grantedPermissions.forEach { grantedList.put(it) }
                ret.put("permissions", grantedList)
                call.resolve(ret)
            } catch (e: Exception) {
                val ret = JSObject()
                ret.put("granted", true)
                ret.put("permissions", JSArray())
                call.resolve(ret)
            }
        }
    }

    @PluginMethod
    fun readActivities(call: PluginCall) {
        val limit = call.getInt("limit", 20) ?: 20

        scope.launch {
            try {
                val client = HealthConnectClient.getOrCreate(context)

                val endTime = Instant.now()
                val startTime = endTime.minus(java.time.Duration.ofDays(365)) // last 365 days

                val response = client.readRecords(
                    ReadRecordsRequest(
                        recordType = ExerciseSessionRecord::class,
                        timeRangeFilter = TimeRangeFilter.between(startTime, endTime),
                        ascendingOrder = false,
                        pageSize = limit
                    )
                )

                val activitiesArray = JSArray()

                for (session in response.records) {
                    val actObj = JSObject()
                    actObj.put("id", session.metadata.id)
                    val title = session.title ?: getReadableExerciseType(session.exerciseType)
                    actObj.put("title", title)
                    actObj.put("exerciseType", getReadableExerciseType(session.exerciseType))
                    actObj.put("startTime", DateTimeFormatter.ISO_INSTANT.format(session.startTime))
                    actObj.put("endTime", DateTimeFormatter.ISO_INSTANT.format(session.endTime))

                    val durationMinutes = java.time.Duration.between(session.startTime, session.endTime).toMinutes()
                    actObj.put("durationMinutes", durationMinutes.toDouble())

                    // Query Distance within session range safely
                    var distanceKm = 0.0
                    try {
                        val distResp = client.readRecords(
                            ReadRecordsRequest(
                                recordType = DistanceRecord::class,
                                timeRangeFilter = TimeRangeFilter.between(session.startTime, session.endTime)
                            )
                        )
                        val totalMeters = distResp.records.sumOf { it.distance.inMeters }
                        distanceKm = totalMeters / 1000.0
                    } catch (e: Exception) {
                        // Ignore sub-record errors if permissions not granted
                    }
                    actObj.put("distanceKm", distanceKm)

                    // Query Elevation Gained safely
                    var elevationGainedM = 0.0
                    try {
                        val elevResp = client.readRecords(
                            ReadRecordsRequest(
                                recordType = ElevationGainedRecord::class,
                                timeRangeFilter = TimeRangeFilter.between(session.startTime, session.endTime)
                            )
                        )
                        elevationGainedM = elevResp.records.sumOf { it.elevation.inMeters }
                    } catch (e: Exception) {
                        // Ignore sub-record errors
                    }
                    actObj.put("elevationGainedM", elevationGainedM)

                    // Query Average Heart Rate safely
                    var avgHeartRate = 0
                    try {
                        val hrResp = client.readRecords(
                            ReadRecordsRequest(
                                recordType = HeartRateRecord::class,
                                timeRangeFilter = TimeRangeFilter.between(session.startTime, session.endTime)
                            )
                        )
                        var hrSum = 0L
                        var hrCount = 0L
                        for (record in hrResp.records) {
                            for (sample in record.samples) {
                                hrSum += sample.beatsPerMinute
                                hrCount++
                            }
                        }
                        if (hrCount > 0) {
                            avgHeartRate = (hrSum / hrCount).toInt()
                        }
                    } catch (e: Exception) {
                        // Ignore sub-record errors
                    }
                    actObj.put("avgHeartRate", avgHeartRate)

                    // Query Steps safely
                    var steps = 0
                    try {
                        val stepsResp = client.readRecords(
                            ReadRecordsRequest(
                                recordType = StepsRecord::class,
                                timeRangeFilter = TimeRangeFilter.between(session.startTime, session.endTime)
                            )
                        )
                        steps = stepsResp.records.sumOf { it.count }.toInt()
                    } catch (e: Exception) {
                        // Ignore sub-record errors
                    }
                    actObj.put("steps", steps)

                    // Handle ExerciseRouteResult
                    try {
                        when (val routeResult = session.exerciseRouteResult) {
                            is ExerciseRouteResult.Data -> {
                                val locations = routeResult.exerciseRoute.route
                                if (locations.isNotEmpty()) {
                                    actObj.put("hasRoute", true)
                                    actObj.put("routeConsentRequired", false)

                                    val firstLoc = locations.first()
                                    actObj.put("lat", firstLoc.latitude)
                                    actObj.put("lng", firstLoc.longitude)

                                    val gpxBuilder = StringBuilder()
                                    gpxBuilder.append("<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n")
                                    gpxBuilder.append("<gpx version=\"1.1\" creator=\"Alpine Tracker Health Connect\" xmlns=\"http://www.topografix.com/GPX/1/1\">\n")
                                    gpxBuilder.append("  <trk>\n")
                                    gpxBuilder.append("    <name>").append(escapeXml(title)).append("</name>\n")
                                    gpxBuilder.append("    <trkseg>\n")

                                    for (loc in locations) {
                                        gpxBuilder.append("      <trkpt lat=\"").append(loc.latitude).append("\" lon=\"").append(loc.longitude).append("\">\n")
                                        loc.altitude?.let { alt ->
                                            gpxBuilder.append("        <ele>").append(alt.inMeters).append("</ele>\n")
                                        }
                                        gpxBuilder.append("        <time>").append(DateTimeFormatter.ISO_INSTANT.format(loc.time)).append("</time>\n")
                                        gpxBuilder.append("      </trkpt>\n")
                                    }

                                    gpxBuilder.append("    </trkseg>\n")
                                    gpxBuilder.append("  </trk>\n")
                                    gpxBuilder.append("</gpx>")

                                    actObj.put("gpxTrack", gpxBuilder.toString())
                                } else {
                                    actObj.put("hasRoute", false)
                                    actObj.put("routeConsentRequired", false)
                                    actObj.put("gpxTrack", null)
                                    actObj.put("lat", null)
                                    actObj.put("lng", null)
                                }
                            }
                            is ExerciseRouteResult.ConsentRequired -> {
                                actObj.put("hasRoute", false)
                                actObj.put("routeConsentRequired", true)
                                actObj.put("gpxTrack", null)
                                actObj.put("lat", null)
                                actObj.put("lng", null)
                            }
                            else -> { // ExerciseRouteResult.NoData or others
                                actObj.put("hasRoute", false)
                                actObj.put("routeConsentRequired", false)
                                actObj.put("gpxTrack", null)
                                actObj.put("lat", null)
                                actObj.put("lng", null)
                            }
                        }
                    } catch (e: Exception) {
                        actObj.put("hasRoute", false)
                        actObj.put("routeConsentRequired", false)
                        actObj.put("gpxTrack", null)
                        actObj.put("lat", null)
                        actObj.put("lng", null)
                    }

                    activitiesArray.put(actObj)
                }

                val result = JSObject()
                result.put("activities", activitiesArray)
                call.resolve(result)

            } catch (e: Exception) {
                call.reject("Error reading activities from Health Connect: " + e.message)
            }
        }
    }

    @PluginMethod
    fun writeActivity(call: PluginCall) {
        val title = call.getString("title", "Actividad de Alpine Tracker") ?: "Actividad de Alpine Tracker"
        val exerciseType = call.getString("exerciseType", "other") ?: "other"
        val startTimeISO = call.getString("startTimeISO")
        val endTimeISO = call.getString("endTimeISO")
        val distanceKm = call.getDouble("distanceKm", 0.0) ?: 0.0
        val elevationGainedM = call.getDouble("elevationGainedM", 0.0) ?: 0.0
        val notes = call.getString("notes", "") ?: ""

        if (startTimeISO == null || endTimeISO == null) {
            call.reject("startTimeISO and endTimeISO are required")
            return
        }

        scope.launch {
            try {
                val client = HealthConnectClient.getOrCreate(context)
                val startInstant = Instant.parse(startTimeISO)
                val endInstant = Instant.parse(endTimeISO)
                val zoneOffset = ZoneOffset.UTC

                val exerciseTypeInt = when (exerciseType.lowercase().trim()) {
                    "andar", "hike", "hiking", "walk", "walking", "senderismo" -> ExerciseSessionRecord.EXERCISE_TYPE_HIKING
                    "carrera", "run", "running", "trail" -> ExerciseSessionRecord.EXERCISE_TYPE_RUNNING
                    "deportiva", "clásica", "clasica", "multilargo", "bloque", "psicobloc", "artificial", "climb", "climbing", "escalada" -> ExerciseSessionRecord.EXERCISE_TYPE_ROCK_CLIMBING
                    "esquí de travesía", "esqui de travesia", "esquí alpino", "esqui alpino", "ski", "skiing", "esqui", "esquí" -> ExerciseSessionRecord.EXERCISE_TYPE_SKIING
                    "bicicleta", "bici", "cycle", "cycling", "biking", "ciclismo" -> ExerciseSessionRecord.EXERCISE_TYPE_BIKING
                    else -> ExerciseSessionRecord.EXERCISE_TYPE_OTHER_WORKOUT
                }

                val sessionRecord = ExerciseSessionRecord(
                    metadata = HealthMetadata.manualEntry(),
                    startTime = startInstant,
                    startZoneOffset = zoneOffset,
                    endTime = endInstant,
                    endZoneOffset = zoneOffset,
                    exerciseType = exerciseTypeInt,
                    title = title,
                    notes = notes
                )

                val records = mutableListOf<androidx.health.connect.client.records.Record>(sessionRecord)

                if (distanceKm > 0.0) {
                    val distanceRecord = DistanceRecord(
                        metadata = HealthMetadata.manualEntry(),
                        startTime = startInstant,
                        startZoneOffset = zoneOffset,
                        endTime = endInstant,
                        endZoneOffset = zoneOffset,
                        distance = androidx.health.connect.client.units.Length.meters(distanceKm * 1000.0)
                    )
                    records.add(distanceRecord)
                }

                if (elevationGainedM > 0.0) {
                    val elevationRecord = ElevationGainedRecord(
                        metadata = HealthMetadata.manualEntry(),
                        startTime = startInstant,
                        startZoneOffset = zoneOffset,
                        endTime = endInstant,
                        endZoneOffset = zoneOffset,
                        elevation = androidx.health.connect.client.units.Length.meters(elevationGainedM)
                    )
                    records.add(elevationRecord)
                }

                val insertResp = client.insertRecords(records)
                val recordId = insertResp.recordIdsList.firstOrNull() ?: ""

                val ret = JSObject()
                ret.put("id", recordId)
                call.resolve(ret)

            } catch (e: Exception) {
                call.reject("Error writing activity to Health Connect: " + e.message)
            }
        }
    }

    @PluginMethod
    fun openHealthConnectSettings(call: PluginCall) {
        try {
            val intent = Intent("android.health.connect.action.HEALTH_CONNECT_SETTINGS")
            intent.flags = Intent.FLAG_ACTIVITY_NEW_TASK
            try {
                context.startActivity(intent)
                call.resolve()
            } catch (e: Exception) {
                // Fallback to older package or alternative actions
                val fallbackIntent = Intent("androidx.health.ACTION_SHOW_HEALTH_CONNECT_SETTINGS")
                fallbackIntent.flags = Intent.FLAG_ACTIVITY_NEW_TASK
                context.startActivity(fallbackIntent)
                call.resolve()
            }
        } catch (e: Exception) {
            call.reject("Could not open Health Connect settings: " + e.message)
        }
    }

    private fun getReadableExerciseType(typeInt: Int): String {
        return when (typeInt) {
            ExerciseSessionRecord.EXERCISE_TYPE_HIKING -> "Hiking"
            ExerciseSessionRecord.EXERCISE_TYPE_WALKING -> "Walking"
            ExerciseSessionRecord.EXERCISE_TYPE_RUNNING, ExerciseSessionRecord.EXERCISE_TYPE_RUNNING_TREADMILL -> "Running"
            ExerciseSessionRecord.EXERCISE_TYPE_BIKING, ExerciseSessionRecord.EXERCISE_TYPE_BIKING_STATIONARY -> "Biking"
            ExerciseSessionRecord.EXERCISE_TYPE_ROCK_CLIMBING -> "RockClimbing"
            ExerciseSessionRecord.EXERCISE_TYPE_SKIING -> "Skiing"
            ExerciseSessionRecord.EXERCISE_TYPE_SNOWBOARDING -> "Snowboarding"
            ExerciseSessionRecord.EXERCISE_TYPE_SNOWSHOEING -> "Snowshoeing"
            else -> "Other"
        }
    }

    private fun escapeXml(input: String): String {
        return input.replace("&", "&amp;")
                    .replace("<", "&lt;")
                    .replace(">", "&gt;")
                    .replace("\"", "&quot;")
                    .replace("'", "&apos;")
    }
}
