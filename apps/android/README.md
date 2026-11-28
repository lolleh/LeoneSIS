# LeoneSIS Android (Kotlin)

Native Android client scaffold for LeoneSIS, built with **Kotlin** and **Jetpack Compose**.

## Overview

- **Language:** Kotlin
- **UI:** Jetpack Compose (Material 3)
- **Networking (planned):** Retrofit + OkHttp + Kotlin Coroutines
- **Backend:** Reuses the existing LeoneSIS API (`apps/api`) over HTTP(S) JSON endpoints

## Project layout

- `app/src/main/java/sl/leonesis/mobile/` — application code
  - `MainActivity.kt` — entry activity and placeholder welcome screen
  - `api/ApiConfig.kt` — API base URL placeholder (`BuildConfig.API_BASE_URL`)
  - `ui/theme/` — basic Compose theme (navy/blue/green accents)
- `app/src/main/AndroidManifest.xml` — app manifest (includes `INTERNET` permission)
- `app/build.gradle.kts` — module config and dependencies
- `gradlew`, `gradle/wrapper/` — pinned Gradle 8.9 wrapper for AGP 8.7.2

## API configuration

`API_BASE_URL` is defined as a `buildConfigField` in `app/build.gradle.kts`:

- **Debug/default:** `http://10.0.2.2:4000/api` (Android emulator to host machine)
- **Release placeholder:** `https://example.com/api` (replace with your deployed API URL)

For a physical device, point this to your machine's LAN IP or a public HTTPS endpoint.

## Getting started

1. Install JDK 17+ and the Android SDK with `platforms;android-35`, `build-tools;35.0.0` and `platform-tools`.
2. Set `ANDROID_HOME` (for example `$HOME/Android/Sdk`) and add `$ANDROID_HOME/platform-tools` to `PATH`.
3. Build from the CLI: `ANDROID_HOME=$HOME/Android/Sdk ./gradlew assembleDebug`.
4. Open the `apps/android` directory in Android Studio if you prefer IDE sync and an emulator.
5. Start the LeoneSIS API locally (`npm run dev:api` from the repo root) if using the local backend.
6. Run the app on an emulator or device.

## Next steps

- Implement authentication against `/api/auth/*` (school selection, login, token refresh/storage).
- Add typed API models and Retrofit services for modules in `apps/api/src/modules/*`.
- Build role-based screens (admin/teacher/student/parent) mirroring the web app flows.
- Add secure storage for tokens, file upload/download handling, PDF viewing, and offline-aware behavior as needed.
