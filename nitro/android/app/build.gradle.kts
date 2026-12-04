plugins {
  id("com.android.application")
  id("org.jetbrains.kotlin.android")
  id("com.margelo.nitroui")
}

android {
  namespace = "com.example.trovenitro"
  compileSdk = 36
  ndkVersion = "29.0.14206865"
  defaultConfig {
    // Distinct from the Expo app (com.rewind.trove) so both install side by side.
    applicationId = "com.rewind.trove.nitro"
    minSdk = 26
    targetSdk = 36
    versionCode = 1
    versionName = "1.0.2"
  }
  signingConfigs {
    getByName("debug") {
      storeFile = file("debug.keystore")
      storePassword = "android"
      keyAlias = "androiddebugkey"
      keyPassword = "android"
    }
  }
  buildTypes {
    getByName("debug") {
      signingConfig = signingConfigs.getByName("debug")
    }
    getByName("release") {
      // Caution! In production, you need to generate your own keystore file.
      // See https://developer.android.com/studio/publish/app-signing.
      signingConfig = signingConfigs.getByName("debug")
    }
  }
}

dependencies {
  val runtime = project(":runtime")
  implementation(runtime)
}
