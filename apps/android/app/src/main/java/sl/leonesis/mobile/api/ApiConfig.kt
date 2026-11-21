package sl.leonesis.mobile.api

import sl.leonesis.mobile.BuildConfig

/**
 * Central API configuration for the LeoneSIS Android app.
 *
 * The existing LeoneSIS backend (apps/api) serves JSON over HTTP(S) at /api.
 * - Android emulator: http://10.0.2.2:4000/api reaches the host machine.
 * - Physical device: use your machine's LAN IP or a deployed HTTPS URL.
 */
object ApiConfig {
    const val BASE_URL: String = BuildConfig.API_BASE_URL

    // TODO: Add auth token storage/refresh (access + rotating refresh token),
    // tenant/school selection, and Retrofit service interfaces matching apps/api.
}
