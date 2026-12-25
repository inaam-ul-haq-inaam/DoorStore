# Add project specific ProGuard rules here.
# By default, the flags in this file are appended to flags specified
# in /usr/local/Cellar/android-sdk/24.3.3/tools/proguard/proguard-android.txt
# You can edit the include path and order by changing the proguardFiles
# directive in build.gradle.
#
# For more details, see
#   http://developer.android.com/guide/developing/tools/proguard.html

# Add any project specific keep options here:

# ---------------------------------------------------------------------------
# DoorStore release hardening (R8) — keep rules for native libs that rely on
# JNI/reflection. Without these, release builds can crash at runtime even
# though they compile. Verify on a device after every dependency upgrade.
# ---------------------------------------------------------------------------

# React Native + Hermes
-keep class com.facebook.react.** { *; }
-keep class com.facebook.jni.** { *; }
-dontwarn com.facebook.react.**

# Firebase / Google Play services + RN Firebase bridge
-keep class com.google.firebase.** { *; }
-keep class com.google.android.gms.** { *; }
-keep class io.invertase.firebase.** { *; }
-dontwarn com.google.firebase.**
-dontwarn com.google.android.gms.**
-dontwarn io.invertase.firebase.**

# Notifee (push notification display)
-keep class io.invertase.notifee.** { *; }
-keep class app.notifee.** { *; }
-dontwarn io.invertase.notifee.**
-dontwarn app.notifee.**

# Reanimated / Worklets / Screens / Gesture Handler / SafeArea (JNI callbacks)
-keep class com.swmansion.reanimated.** { *; }
-keep class com.swmansion.worklets.** { *; }
-keep class com.swmansion.rnscreens.** { *; }
-keep class com.swmansion.gesturehandler.** { *; }
-keep class com.swmansion.common.** { *; }
-keep class com.th3rdwave.safeareacontext.** { *; }

# AsyncStorage v3 (Room + SharedStorage)
-keep class org.asyncstorage.** { *; }
-keep class * extends androidx.room.RoomDatabase { *; }

# Other React Native native modules
-keep class com.agontuk.RNFusedLocation.** { *; }
-keep class com.oblador.vectoricons.** { *; }
-keep class com.reactnativecommunity.** { *; }
-keep class com.imagepicker.** { *; }
-keep class fr.greweb.reactnativeviewshot.** { *; }
-keep class com.christopherdro.RNPrint.** { *; }
