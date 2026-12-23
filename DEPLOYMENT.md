# Cloud deployment status and guide

## What is and is not ready

The repository now has a code path for a private Vercel web app, a Railway API/control plane, and a separate Android worker. The worker can run on your existing Windows PC, which already has the Android SDK and AVD, or on a separate Linux/KVM VM. Railway is not the emulator host.

This is deployment configuration, not a deployed service. No Railway project, Vercel project, cloud VM, provider account, phone number, or paid service has been created or tested. The Windows click-to-connect launcher is provided, but has not yet been tested against a live Railway API.

| Capability | Cloud status |
| --- | --- |
| Owner-only web sign-in | Implemented; automated tests, production build, and live deployment still need verification |
| Device lifecycle and browser screen/input API | Routed through the cloud worker; live cloud-worker operation is unverified |
| Worker offline behavior | Fails closed; API queue is in memory and requires one Railway API replica |
| SQLite persistence | Requires a Railway Volume mounted at `/app/data` |
| APK upload and file transfer | Unsupported in cloud-worker mode; local staging paths are not shared with the worker |
| Android camera companion | HTTPS upload relay is implemented for cross-device use; real-phone/cloud verification is pending |
| SMS and voice | Not integrated or tested; no provider credentials or number are configured |

Do not set `NEXT_PUBLIC_API_URL` in the Vercel production environment. An empty value makes the browser use the same-origin authenticated proxy rather than contacting the API directly.

## Cross-device dashboard and camera

The deployed dashboard can be opened from Windows, Mac, or another computer after owner sign-in. The browser computer does not need the Android SDK or a USB connection. Emulator controls still depend on the separate worker PC being signed in, awake, and online.

For Android camera preview, download the companion APK from the signed-in app's **Connection guide**. Open **Camera & QR**, create a pairing, and enter the generated upload URL and short-lived token in the companion. The Android phone needs internet access and camera permission; it can be on the same Wi-Fi as the browser computer, but this is not required. Camera frames travel over HTTPS through Vercel to the Railway API. The API holds only the latest frame in memory and does not store it on disk. Keep the companion foregrounded and stop the session when finished.

This relay is not a LAN listener and does not inject the physical phone camera into apps inside the emulator. Never make the admin API or ADB ports publicly reachable. The downloadable APK and cloud path still require validation on a physical Android phone before being considered production-verified.

## Prerequisites

- A Vercel account for the Next.js web app.
- A Railway account for the API/control plane and a persistent Volume.
- One Android worker host: easiest is your existing Windows PC with the Android SDK and AVD already configured. Keep it powered on and connected to the internet while using the cloud phone. Alternatively, use a Linux VM with Android Emulator and working `/dev/kvm`.
- Node.js 22 for local build checks and the worker.
- Three independently generated secrets: `API_PROXY_SECRET`, `WORKER_TOKEN`, and `SESSION_SECRET`. Generate a secret locally, for example:

  ```sh
  node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
  ```

  Generate a new value for each secret. Never use a `NEXT_PUBLIC_` variable for a secret. The owner password must be at least 32 characters.

## Railway API

1. Import `https://github.com/Oluwasegun122/virtual-phone` into Railway. The included `railway.json` selects `services/api/Dockerfile`.
2. Add a Railway Volume mounted at `/app/data`; the database path is `/app/data/vatural-phone.sqlite`.
3. Configure these Railway variables:

   | Variable | Value |
   | --- | --- |
   | `REMOTE_WORKER_ENABLED` | `true` |
   | `API_HOST` | `0.0.0.0` |
   | `API_PROXY_SECRET` | The private proxy secret |
   | `WORKER_TOKEN` | A different private worker secret |
   | `ADMIN_EMAIL` | The one owner's email |
   | `ADMIN_PASSWORD` | A unique password of at least 32 characters |
   | `SESSION_SECRET` | The session secret, also set on Vercel |
   | `WEB_URL` | Exact public Vercel origin, e.g. `https://your-app.vercel.app` |
   | `DATABASE_PATH` | `/app/data/vatural-phone.sqlite` |
   | `MAX_CONCURRENT_DEVICES` | `1` for the initial worker |
   | `FREE_RAM_THRESHOLD_MB` | `500` (configurable; this is a low floor) |
   | `FREE_DISK_THRESHOLD_MB` | `3072` (configurable) |
   | `EMULATOR_NO_WINDOW` | `true` |

   Railway supplies `PORT`; the API uses it automatically. Set the health check path to `/api/health`. Keep a single API replica: worker jobs and pending RPC results are currently held in process memory and are not replicated or durable.
4. Generate a Railway public HTTPS domain for the API. The health endpoint is public; control routes require the private proxy secret, and worker routes require the separate worker token.

## Vercel web app

1. Import the separate frontend repository, `https://github.com/Oluwasegun122/virtual-phone-web`, into Vercel and set its Root Directory to `apps/web`. Keep the repository root lockfile/workspaces available during install and build.
2. Use Node.js 22 and the default Next.js production build.
3. Set these server/runtime and build environment variables:

   | Variable | Value |
   | --- | --- |
   | `PUBLIC_DEPLOYMENT_AUTH` | `true` |
   | `NEXT_PUBLIC_PUBLIC_DEPLOYMENT_AUTH` | `true` (shows the sign-out control) |
   | `API_ORIGIN` | Railway API HTTPS origin only; no path suffix |
   | `API_PROXY_SECRET` | Same value as Railway |
   | `SESSION_SECRET` | Same value as Railway |

   Leave `NEXT_PUBLIC_API_URL` unset. The Vercel proxy validates the signed 12-hour owner session, strips browser cookies and bearer credentials before forwarding requests, and adds `x-vphone-service-token` only to protected API requests. Worker endpoints are never exposed through the web proxy. Vercel deployments fail closed if `PUBLIC_DEPLOYMENT_AUTH` is missing.
4. Set Railway's `WEB_URL` to the exact Vercel production origin. If using a custom domain, use that domain consistently on both sides.
5. Redeploy after setting environment variables. Test the owner login, session expiry/logout, device operations, and API error paths before sharing the URL.

## Windows PC worker (recommended for the first run)

This uses the Android SDK and AVD on your Windows PC. The PC must stay awake and online whenever you want the cloud dashboard to control the phone. The launcher changes environment variables only for the worker process; it does not change Windows settings.

1. Use your existing backend repository checkout on Windows. If you do not already have it, download/clone `https://github.com/Oluwasegun122/virtual-phone` and install Node.js 22.
2. Copy `.env.example` to `.env` once, then set `API_ORIGIN` (or `WORKER_CONTROL_URL`) to the Railway HTTPS origin and `WORKER_TOKEN` to the exact Railway worker token. If `WORKER_CONTROL_URL` is blank, the launcher reuses `API_ORIGIN`. Keep `.env` private; it is ignored by Git. Set `ANDROID_SDK_ROOT` if your SDK is not under `%LOCALAPPDATA%\Android\Sdk`. Set `JAVA_HOME` if Java is not discoverable from `PATH`.
3. If this checkout has no `node_modules` folder, run `npm ci` once from the repository folder.
4. Double-click `scripts/Install-Worker-Startup.cmd` once. It adds a shortcut to your Windows user Startup folder and starts the worker hidden now. This is the one-time local setup; no command prompt is needed each time afterward.
5. After signing in to Windows, the worker starts automatically. Use Create phone / Start from the website; it waits up to five minutes for the worker and required host capacity. The PC must stay awake and online.
6. Check `logs/cloud-worker.out.log` for `Android worker registered with control plane.` and `logs/cloud-worker.err.log` if it does not connect. Double-click `scripts/Uninstall-Worker-Startup.cmd` to remove auto-start and stop the managed worker.

The worker uses outbound HTTPS requests and does not expose ADB publicly. Do not send the worker token to anyone. The Windows worker does not need a public IP address. Auto-start runs only for your Windows user sign-in; it does not run before you sign in or if the PC is powered off.

## Linux/KVM worker (optional)

1. Use a provider/VM with `/dev/kvm` and verify Android Emulator can use KVM acceleration before paying for the VM.
2. Install/configure Android SDK tools, a compatible system image, and JDK. Check out `https://github.com/Oluwasegun122/virtual-phone`, install Node.js 22 and dependencies, then configure `WORKER_CONTROL_URL`, `WORKER_TOKEN`, `ANDROID_SDK_ROOT`, and `JAVA_HOME`.
3. Start with `npm run start:worker` and confirm the API reports the worker online.

## SMS and voice: current boundary

Neither SMS nor voice is currently connected to the app. A successful cloud dashboard deployment will not provide a SIM, carrier number, SMS inbox, or telephone calls.

The researched candidate for a first provider integration is Twilio, subject to the owner's own provider account, number eligibility, credentials, regulatory registration, and manual tests:

- Twilio documents two-way SMS in the United States: https://www.twilio.com/en-us/guidelines/us/sms
- Twilio documents that two-way SMS is not supported in Nigeria: https://www.twilio.com/en-us/guidelines/ng/sms
- Twilio documents US voice availability: https://www.twilio.com/en-us/guidelines/us/voice

No Nigeria-issued number has been verified here to meet the combined requirement of two-way SMS plus inbound and outbound voice. The browser and Android voice SDK flows, provider webhooks, SMS inbox/retention, and number configuration are not implemented. Do not promise Nigerian SMS support or claim any telephony capability until a specific eligible provider/number is verified.

The Android emulator itself has no SIM or ordinary carrier number. An external provider number is a separate service, not a SIM inserted into the emulator. No automated account creation, verification-code processing, number spoofing, or verification bypass is part of this project.

## Cost and security considerations

The free/paid status and cost depend on the selected Vercel plan, Railway usage/Volume, KVM VM size and uptime, storage, and provider usage. No provider or VM plan has been selected, so this guide does not claim a price. SMS and calls can incur per-message, per-minute, number rental, and regulatory fees.

The API proxy secret, worker token, admin password, and session secret must be strong, distinct where specified, stored only in service environment settings, and rotated if exposed. Keep the API at one replica until the in-memory worker queue is replaced with durable shared job state. Use HTTPS for API and worker traffic; do not expose ADB or emulator ports to the public internet.
