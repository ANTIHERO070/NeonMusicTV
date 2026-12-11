import java.io.StringReader
import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// La llave de firma NO va dentro del proyecto: sus datos se leen de "keystore.properties"
// (archivo que creas tú y que nunca se comparte). Si no existe, el release sale sin firmar.
val keystoreFile = rootProject.file("keystore.properties")
val keystoreProps = Properties().apply {
    // Se lee en UTF-8 (por si la contraseña tiene ñ o acentos) y sin la marca BOM del Bloc de notas.
    if (keystoreFile.exists()) load(StringReader(keystoreFile.readText(Charsets.UTF_8).removePrefix("\uFEFF")))
}

android {
    namespace = "com.mitv.neonmusic"
    compileSdk = 34

    defaultConfig {
        applicationId = "com.mitv.neonmusic"
        minSdk = 29          // Android 10
        targetSdk = 34
        versionCode = 4
        versionName = "1.0.3"
    }

    signingConfigs {
        if (keystoreFile.exists()) {
            create("release") {
                storeFile = file(keystoreProps.getProperty("storeFile"))
                storePassword = keystoreProps.getProperty("storePassword")
                keyAlias = keystoreProps.getProperty("keyAlias")
                keyPassword = keystoreProps.getProperty("keyPassword")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            if (keystoreFile.exists()) signingConfig = signingConfigs.getByName("release")
        }
        debug {
            applicationIdSuffix = ".debug"
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
    buildFeatures { buildConfig = true }
}

dependencies {
    // Solo para que la app se presente ante Apple como Chrome normal (no como navegador incrustado).
    implementation("androidx.webkit:webkit:1.12.1")
}
