# Virtual Phone connection guide

## Open the dashboard from another computer

Open the deployed dashboard URL on Windows, Mac, or another computer and sign in. The browser computer does not need Android SDK tools or USB debugging.

## Connect the Android camera companion

1. Download and install [Vatural Camera Bridge](./vatural-camera-bridge.apk) on Android 8 or later.
2. In the signed-in dashboard, open **Camera & QR** and select **Pair phone camera**.
3. Enter the upload URL and one-time pairing token displayed by the dashboard into the companion app.
4. Start the camera preview and allow camera permission. Keep the companion open in the foreground while streaming.
5. Stop the session from the dashboard or companion when finished.

The Android phone needs internet access. It does not have to be on the same Wi-Fi network as the browser computer. The companion uploads frames over HTTPS through the dashboard to the API. Only the latest frame is held in memory during the session; frames are not saved to disk.

The APK is a debug-signed test build and has not yet been verified on a physical phone. SHA-256: `8F9B7826D4EF47387599ECBFF2DE49E33423EA3343D7C24284F0010059EB7CCF`.

The Android source project is included in the [frontend repository archive](https://github.com/Oluwasegun122/virtual-phone-web/archive/refs/heads/master.zip).

The camera preview is not an emulator webcam and does not inject frames into emulator apps. The separate Windows Android worker must remain signed in, awake, and online for emulator device controls.

## Windows worker

Download the [backend source ZIP](https://github.com/folamilekan122/virtual-phone/archive/refs/heads/master.zip), configure its private `.env`, then run `scripts/Install-Worker-Startup.cmd` once from File Explorer. See the [deployment guide](https://github.com/folamilekan122/virtual-phone/blob/master/DEPLOYMENT.md) for worker configuration.
