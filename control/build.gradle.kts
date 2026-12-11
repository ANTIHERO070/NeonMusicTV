import java.io.StringReader
import java.util.Properties

// "Control Neón": app diminuta (solo Java, sin librerías) cuyo único trabajo es abrir
// la barra flotante de Neón Música. Existe aparte porque el panel de Entradas de TCL
// muestra una sola entrada por app.
plugins { id("com.android.application") }

val keystoreFile = rootProject.file("keystore.properties")
val keystoreProps = Properties().apply {
    if (keystoreFile.exists()) load(StringReader(keystoreFile.readText(Charsets.UTF_8).removePrefix("﻿")))
}

android {
    namespace = "com.mitv.neoncontrol"
    compileSdk = 34
    defaultConfig {
        applicationId = "com.mitv.neoncontrol"
        minSdk = 29
        targetSdk = 34
        versionCode = 2
        versionName = "1.0.1"
    }
    signingConfigs {
        if (keystoreFile.exists()) {
            create("release") {
                // misma llave que Neón Música (la ruta se resuelve igual que en :app)
                storeFile = project(":app").file(keystoreProps.getProperty("storeFile"))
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
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"))
            if (keystoreFile.exists()) signingConfig = signingConfigs.getByName("release")
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}
