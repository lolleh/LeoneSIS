import Foundation

/// Central API configuration for the LeoneSIS iOS app.
///
/// The existing LeoneSIS backend (apps/api) serves JSON over HTTP(S) at /api.
/// - iOS simulator: http://localhost:4000/api can reach a locally running API.
/// - Physical device: use your machine's LAN IP or a deployed HTTPS URL.
enum APIConfig {
    #if DEBUG
    static let baseURL = "http://localhost:4000/api"
    #else
    static let baseURL = "https://example.com/api" // Replace with production API URL
    #endif

    // TODO: Add auth token storage/refresh (access + rotating refresh token),
    // tenant/school selection, and URLSession/HTTP client services matching apps/api.
}
