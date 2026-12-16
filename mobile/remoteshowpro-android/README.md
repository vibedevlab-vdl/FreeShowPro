# RemoteShowPro — Android Companion App (Vibe Dev Lab)

Direct-distribution Android companion app for **FreeShowPro** (`applicationId: id.vibedevlab.remoteshowpro`).

## Features
- **Studio Dark Native Launcher** (`#0B0E14` / `#111621` / `#3B82F6` / `#38BDF8`)
- **Automatic LAN Discovery (NSD / mDNS)** for `_freeshow._udp.` (`freeshow-REMOTE-*`, `freeshow-STAGE-*`, `freeshow-CONTROLLER-*`, `freeshow-OUTPUT_STREAM-*`)
- **Quick Mode Selector**: `RemoteShowPro (:5510)`, `StageShow (:5511)`, `ControlShow (:5512)`, `OutputShow (:5513)`
- **Manual IP:Port Connection** persisted with `SharedPreferences`
- **Fullscreen Production WebView**: JavaScript + DOM storage enabled, local LAN HTTP cleartext allowed, `FLAG_KEEP_SCREEN_ON`, WebView history back navigation, and floating quick-reconnect pill + disconnect recovery screen.

## Building Locally
Requires **JDK 17**, **Android SDK (API 34)**, and **Gradle 8.7** (installed automatically in GitHub Actions via `gradle/actions/setup-gradle@v4`):

```bash
gradle -p mobile/remoteshowpro-android assembleRelease
```

Optional release signing environment variables:
- `ANDROID_KEYSTORE_PATH`
- `ANDROID_KEYSTORE_PASSWORD`
- `ANDROID_KEY_ALIAS`
- `ANDROID_KEY_PASSWORD`

When unset, the build falls back to Android debug signing so the output APK (`app/build/outputs/apk/release/app-release.apk`) remains directly installable via sideloading.
