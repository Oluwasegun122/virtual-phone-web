const capabilities = [
  { name: "Screen view and input", status: "untested", detail: "Low-rate screenshots, tap, swipe, navigation keys, and allowlisted text/paste. Live browser behavior still needs manual confirmation." },
  { name: "APK installation", status: "untested", detail: "Local .apk upload up to 150 MB, ZIP-signature check, adb install -r, and temporary-file cleanup. Not yet verified against the real emulator." },
  { name: "Installed app listing", status: "untested", detail: "Lists third-party packages reported by Android's package manager." },
  { name: "Download-folder file transfer", status: "untested", detail: "Uploads and downloads files in /sdcard/Download, limited to 100 MB with path-safe names. Not yet verified against the real emulator." },
  { name: "Android camera preview and QR scan", status: "untested", detail: "The Android Camera2 companion can upload frames through an authenticated, short-lived HTTPS pairing to the cloud dashboard. The browser preview and manual QR scan are implemented, but the APK and cloud path have not been verified on a real phone." },
  { name: "Provider-issued number, SMS, and voice", status: "unsupported", detail: "No provider is connected and no number has been purchased. A local VPH identifier is not a telephone number. US provider options require registration; a complete Nigeria two-way SMS and voice provider has not been verified." },
  { name: "Google sign-in verification", status: "unsupported", detail: "This virtual phone has no SIM or phone number. SMS or call verification will not work. Use only manual, legitimate account flows; account creation, verification-code automation, and verification bypasses are not supported." },
];

export default function CapabilitiesPage() {
  return (
    <div>
      <header className="page-heading">
        <div><div className="eyebrow">What this phone can do</div><h1>Capabilities</h1><p>Statuses distinguish implemented behavior from real-device verification.</p></div>
      </header>
      <section className="surface-card form-card">
        {capabilities.map((capability) => (
          <div className="capability-row" key={capability.name}>
            <div><h2>{capability.name}</h2><p>{capability.detail}</p></div>
            <span className={`capability-status ${capability.status}`}>{capability.status}</span>
          </div>
        ))}
      </section>
    </div>
  );
}
