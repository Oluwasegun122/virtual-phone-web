# Vatural Camera Bridge for Android

This foreground-only Camera2 companion sends JPEG frames to the paired dashboard. Cloud pairing uploads over HTTPS; local development can use the loopback ADB reverse endpoint. The app does not save frames and stops capture when it leaves the foreground.

## Build

Requirements: JDK 17 or newer and Android SDK Platform 36.

```powershell
.\gradlew.bat :app:assembleDebug
```

```sh
./gradlew :app:assembleDebug
```

The installable debug APK is written to `app/build/outputs/apk/debug/app-debug.apk`. The checked-in dashboard download is a debug-signed test build; no release signing key is included. This project has not yet been verified on a physical Android phone.
