import Link from "next/link";

export default function ConnectionGuide() {
  return (
    <div>
      <header className="page-heading">
        <div>
          <div className="eyebrow">Setup once, use across devices</div>
          <h1>Connection guide</h1>
          <p>Sign in from Windows, Mac, or another computer. Your Android worker and camera companion connect securely over the internet.</p>
        </div>
        <a className="button button-secondary" href="/downloads/connection-guide.md" download>Download this guide</a>
      </header>

      <section className="guide-grid">
        <article className="surface-card guide-card">
          <div className="eyebrow">1 · Android camera</div>
          <h2>Download the camera companion</h2>
          <p>Install this app on the Android phone whose camera you want to preview. It requests camera permission only when you start a session.</p>
          <a className="button" href="/downloads/vatural-camera-bridge.apk" download>Download Android APK</a>
          <a className="button button-secondary" href="https://github.com/Oluwasegun122/virtual-phone-web/archive/refs/heads/master.zip" target="_blank" rel="noreferrer">Download companion source</a>
          <p className="field-hint">Android 8 or later · debug-signed test build · not yet verified on a physical phone.</p>
          <p className="field-hint">SHA-256: <code>8F9B7826D4EF47387599ECBFF2DE49E33423EA3343D7C24284F0010059EB7CCF</code></p>
        </article>

        <article className="surface-card guide-card">
          <div className="eyebrow">2 · Dashboard access</div>
          <h2>Open the website anywhere</h2>
          <ol>
            <li>Open your deployed dashboard URL on the Windows PC, Mac, or other computer.</li>
            <li>Sign in with the owner account.</li>
            <li>Open <Link href="/camera">Camera &amp; QR</Link> and choose <strong>Pair phone camera</strong>.</li>
            <li>Copy the upload URL and one-time token into the Android companion.</li>
          </ol>
          <p className="field-hint">The computer displaying the website does not need Android SDK tools, USB debugging, or a direct connection to the phone.</p>
        </article>

        <article className="surface-card guide-card">
          <div className="eyebrow">3 · Start the preview</div>
          <h2>Connect over Wi-Fi or mobile data</h2>
          <ol>
            <li>Open the companion on your Android phone and enter the two values from the dashboard.</li>
            <li>Tap <strong>Start camera preview</strong> and allow camera access.</li>
            <li>Keep the companion open in the foreground while viewing frames in the dashboard.</li>
            <li>Stop the session from either the dashboard or companion when finished.</li>
          </ol>
          <p className="field-hint">The Android phone needs internet access. It does not have to be on the same Wi-Fi as the computer running the browser; same Wi-Fi works too.</p>
        </article>

        <article className="surface-card guide-card">
          <div className="eyebrow">4 · Android worker</div>
          <h2>Keep phone controls online</h2>
          <p>The cloud dashboard controls an Android emulator through the worker host, not through the browser computer. The Windows worker PC must be signed in, awake, and online.</p>
          <a className="button button-secondary" href="https://github.com/folamilekan122/virtual-phone/archive/refs/heads/master.zip" target="_blank" rel="noreferrer">Download Windows worker source</a>
          <p className="field-hint">Use the one-time <code>scripts/Install-Worker-Startup.cmd</code> setup from the backend folder. This is separate from the camera companion.</p>
        </article>
      </section>

      <section className="surface-card guide-notice">
        <h2>Network and privacy notes</h2>
        <ul>
          <li>Being on the same Wi-Fi cannot make a public Vercel website directly access a private device. The companion instead sends camera frames over HTTPS through the dashboard to the API.</li>
          <li>Only the most recent frame is held in API memory for the active session; frames are not saved to disk. QR scanning happens only when you press the scan button.</li>
          <li>The pairing token is temporary and grants access only to that camera session. Do not share it. Stop the session when you are done.</li>
          <li>This camera preview does not turn the phone into an emulator webcam and does not inject camera frames into apps inside the emulator.</li>
          <li>For another computer to manage emulator devices, the configured worker must stay online. A Mac can use the dashboard, but cannot wake a powered-off Windows worker or control a phone attached only to an unavailable PC.</li>
        </ul>
      </section>
    </div>
  );
}
