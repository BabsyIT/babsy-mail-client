plugins {
    id("com.android.application")
    // The Flutter Gradle Plugin must be applied after the Android and Kotlin Gradle plugins.
    id("dev.flutter.flutter-gradle-plugin")
}

android {
    namespace = "ch.babsy.mail.mobil"
    compileSdk = flutter.compileSdkVersion
    ndkVersion = flutter.ndkVersion

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    defaultConfig {
        // TODO: Specify your own unique Application ID (https://developer.android.com/studio/build/application-id.html).
        applicationId = "ch.babsy.mail.mobil"
        // You can update the following values to match your application needs.
        // For more information, see: https://flutter.dev/to/review-gradle-config.
        minSdk = 26 // wie Babsy-Apps: alte Geräte lange halten
        targetSdk = flutter.targetSdkVersion
        // Uses the version code from pubspec.yaml. When using split APKs, 1000 * ABI_VERSION
        // is added automatically by Flutter. (https://developer.android.com/studio/build/configure-apk-splits#configure-APK-versions)
        // You can force using the value of versionCode by specifying the `-P force-version-code-ignoring-abi=true`
        // flag during build.
        versionCode = flutter.versionCode
        versionName = flutter.versionName
    }

    // Release-Schlüssel nur in der CI (mobil-release.yml): Pfad und Passwort
    // kommen aus der Umgebung, der Schlüssel selbst nur aus dem GitHub-Secret.
    // Lokal fehlen sie, dann signiert Gradle mit dem Debug-Schlüssel, damit
    // `flutter run --release` weiter geht. Den Schlüssel nie wechseln: Android
    // nimmt ein Update nur mit demselben Schlüssel an.
    val releaseSchluessel = System.getenv("BABSY_KEYSTORE")
    signingConfigs {
        if (releaseSchluessel != null) {
            create("babsy") {
                storeFile = file(releaseSchluessel)
                storePassword = System.getenv("BABSY_KEYSTORE_PASSWORT")
                keyAlias = "babsy-mail"
                // PKCS12: Schlüssel- und Speicherpasswort sind dasselbe.
                keyPassword = System.getenv("BABSY_KEYSTORE_PASSWORT")
            }
        }
    }

    buildTypes {
        release {
            signingConfig = signingConfigs.getByName(if (releaseSchluessel != null) "babsy" else "debug")
        }
    }
}

kotlin {
    compilerOptions {
        jvmTarget = org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17
    }
}

flutter {
    source = "../.."
}
