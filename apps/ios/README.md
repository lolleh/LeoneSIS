# LeoneSIS iOS (Swift)

Native iOS client scaffold for LeoneSIS, built with **Swift** and **SwiftUI**.

## Overview

- **Language:** Swift
- **UI:** SwiftUI
- **Networking (planned):** URLSession (or a lightweight HTTP client) with Codable models
- **Backend:** Reuses the existing LeoneSIS API (`apps/api`) over HTTP(S) JSON endpoints

## Project layout

- `LeoneSIS.xcodeproj/` — Xcode project
- `LeoneSIS/` — application sources
  - `LeoneSISApp.swift` — app entry point
  - `ContentView.swift` — placeholder welcome screen
  - `APIConfig.swift` — API base URL placeholder (debug/release)
  - `Assets.xcassets/` — app icon and accent color placeholders
  - `Preview Content/` — SwiftUI preview assets

## API configuration

`APIConfig.baseURL` is defined in `LeoneSIS/APIConfig.swift`:

- **Debug:** `http://localhost:4000/api` (iOS simulator to local machine)
- **Release placeholder:** `https://example.com/api` (replace with your deployed API URL)

For a physical device, point this to your machine's LAN IP or a public HTTPS endpoint. If you use plain HTTP during local development, configure App Transport Security in Xcode as appropriate.

## Getting started

1. Install Xcode on macOS.
2. Open `apps/ios/LeoneSIS.xcodeproj` in Xcode.
3. Select a simulator or device and run the app.
4. Start the LeoneSIS API locally (`npm run dev:api` from the repo root) if using the local backend.

## Next steps

- Implement authentication against `/api/auth/*` (school selection, login, token refresh/storage).
- Add Codable models and API client services for modules in `apps/api/src/modules/*`.
- Build role-based screens (admin/teacher/student/parent) mirroring the web app flows.
- Add secure token storage (Keychain), file upload/download handling, PDF viewing, and offline-aware behavior as needed.
