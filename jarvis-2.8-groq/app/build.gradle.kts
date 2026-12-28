plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

val debugStoreFile = providers.environmentVariable("JARVIS_DEBUG_STORE_FILE").orNull
val debugStorePassword = providers.environmentVariable("JARVIS_DEBUG_STORE_PASSWORD").orNull
val debugKeyAlias = providers.environmentVariable("JARVIS_DEBUG_KEY_ALIAS").orNull
val debugKeyPassword = providers.environmentVariable("JARVIS_DEBUG_KEY_PASSWORD").orNull
val debugSigningReady = !debugStoreFile.isNullOrBlank() &&
    !debugStorePassword.isNullOrBlank() &&
    !debugKeyAlias.isNullOrBlank() &&
    !debugKeyPassword.isNullOrBlank() &&
    file(debugStoreFile).isFile

val releaseStoreFile = providers.environmentVariable("JARVIS_RELEASE_STORE_FILE").orNull
val releaseStorePassword = providers.environmentVariable("JARVIS_RELEASE_STORE_PASSWORD").orNull
val releaseKeyAlias = providers.environmentVariable("JARVIS_RELEASE_KEY_ALIAS").orNull
val releaseKeyPassword = providers.environmentVariable("JARVIS_RELEASE_KEY_PASSWORD").orNull
val releaseSigningReady = !releaseStoreFile.isNullOrBlank() &&
    !releaseStorePassword.isNullOrBlank() &&
    !releaseKeyAlias.isNullOrBlank() &&
    !releaseKeyPassword.isNullOrBlank() &&
    file(releaseStoreFile).isFile

android {
    namespace = "com.jarvisverde.app"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.jarvisverde.app"
        minSdk = 26
        targetSdk = 35
        versionCode = 37
        versionName = "2.9.7-groq"
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
    }

    signingConfigs {
        if (debugSigningReady) {
            create("persistentDebug") {
                storeFile = file(debugStoreFile!!)
                storeType = "JKS"
                storePassword = debugStorePassword
                keyAlias = debugKeyAlias
                keyPassword = debugKeyPassword
            }
        }
        if (releaseSigningReady) {
            create("persistentRelease") {
                storeFile = file(releaseStoreFile!!)
                storeType = "JKS"
                storePassword = releaseStorePassword
                keyAlias = releaseKeyAlias
                keyPassword = releaseKeyPassword
            }
        }
    }

    buildTypes {
        debug {
            // Keep the existing debug package ID for side-by-side installation.
            applicationIdSuffix = ".rebuilddebug"
            versionNameSuffix = "-debug"
            isDebuggable = true
            // CI supplies a persistent key from GitHub Secrets. Local builds may use
            // the machine-local Android debug key, but that key is not portable.
            signingConfig = if (debugSigningReady) {
                signingConfigs.getByName("persistentDebug")
            } else {
                signingConfigs.getByName("debug")
            }
        }
        release {
            isMinifyEnabled = false
            if (releaseSigningReady) {
                signingConfig = signingConfigs.getByName("persistentRelease")
            }
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    buildFeatures {
        buildConfig = true
    }

    packaging {
        resources {
            excludes += setOf(
                "META-INF/DEPENDENCIES",
                "META-INF/LICENSE*",
                "META-INF/NOTICE*"
            )
        }
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.activity:activity-ktx:1.10.1")
    implementation("androidx.webkit:webkit:1.13.0")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.8.7")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")

    testImplementation("junit:junit:4.13.2")
}
