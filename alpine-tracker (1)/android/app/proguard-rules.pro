# Add project specific ProGuard rules here.
# You can control the set of applied configuration files using the
# proguardFiles setting in build.gradle.

# Keep Capacitor JavascriptInterface and Plugins from being stripped
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

-keep public class com.getcapacitor.** { *; }
-keepclassmembers class * {
    @com.getcapacitor.PluginMethod public *;
}
-keepclassmembers class * {
    @com.getcapacitor.annotation.ActivityCallback *;
}
-keepclassmembers class * {
    @com.getcapacitor.annotation.CapacitorPlugin *;
}

# Keep custom native plugins
-keep public class com.alpinetracker.app.HealthConnectPlugin { *; }
-keep public class com.alpinetracker.app.FileLinkerPlugin { *; }
-keep public class com.alpinetracker.app.MainActivity { *; }

# Keep Health Connect Client SDK
-keep class androidx.health.connect.client.** { *; }
-dontwarn androidx.health.connect.client.**

# Keep Kotlin Coroutines
-keepnames class kotlinx.coroutines.internal.MainDispatcherFactory { *; }
-keepnames class kotlinx.coroutines.CoroutineExceptionHandler { *; }
-dontwarn kotlinx.coroutines.**

# Strip all Logcat logging in release to prevent leaking personal GPS/health/auth data
-assumenosideeffects class android.util.Log {
    public static boolean isLoggable(java.lang.String, int);
    public static int v(...);
    public static int d(...);
    public static int i(...);
    public static int w(...);
}

# --- gRPC and Firebase Proguard Rules ---
-keep class io.grpc.** { *; }
-dontwarn io.grpc.**

-keep class okhttp3.** { *; }
-dontwarn okhttp3.**
-dontwarn okio.**

-keep class com.google.firebase.firestore.** { *; }
-dontwarn com.google.firebase.firestore.**

-keep class com.google.protobuf.** { *; }
-dontwarn com.google.protobuf.**
-keep class com.google.common.** { *; }
-dontwarn com.google.common.**
