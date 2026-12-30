plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.plugin.compose")
}

android {
    namespace = "br.com.kodenk.notapf"
    compileSdk = 37
    defaultConfig {
        applicationId = "br.com.kodenk.notapf"
        minSdk = 26
        targetSdk = 36
        versionCode = providers.gradleProperty("notaBuild").orElse("1").get().toInt()
        versionName = providers.gradleProperty("notaVersion").orElse("0.1.0").get()
    }
    buildFeatures { compose = true }
    sourceSets["main"].res.directories.add("../assets")
    sourceSets["main"].assets.srcDir("../art/Motion.xcassets")
}

dependencies {
    implementation(project(":shared"))
    implementation("com.caverock:androidsvg-aar:1.4")
    implementation("io.github.kyant0:backdrop:2.0.0")
    implementation("androidx.activity:activity-compose:1.12.4")
    implementation("androidx.compose.foundation:foundation:1.11.2")
    implementation("androidx.compose.material3:material3:1.4.0")
    implementation("androidx.lifecycle:lifecycle-viewmodel-compose:2.10.0")
}
