plugins { id("com.android.application"); id("org.jetbrains.kotlin.android") }

android {
    namespace = "com.fabzora.manager"
    compileSdk = 35
    defaultConfig {
        applicationId = "com.fabzora.manager2"
        minSdk = 23
        targetSdk = 34
        versionCode = 3
        versionName = "0.3.0"
    }
    signingConfigs {
        getByName("debug")
    }
    buildTypes {
        getByName("release") {
            // Sign release variant with Android's debug keystore for direct testing installs.
            signingConfig = signingConfigs.getByName("debug")
            isMinifyEnabled = false
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
}
