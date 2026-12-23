# Cloud deployment status and guide

## What is and is not ready

The repository now has a code path for a private Vercel web app, a Railway API/control plane, and a separate Linux Android worker. The worker must run on a host with Android Emulator and working KVM acceleration; Railway is not the emulator host.

This is deployment configuration, not a deployed service. No Railway project, Vercel project, KVM VM, provider account, phone number, or paid service has been created or tested. Complete a production deployment only after configuring the secrets and infrastructure below.

| Capability | Cloud status |
| --- | --- |
| Owner-only web sign-in | Implemented; automated tests, production build, and live deployment still need verification |
| Device lifecycle and browser screen/input API | Routed through the cloud worker; real cloud-worker operation is unverified |
| Worker offline behavior | Fails closed; API queue is in memory and requires one Railway API replica |
| SQLite persistence | Requires a Railway Volume mounted at `/app/data` |
| APK upload and file transfer | Unsupported in cloud-worker mode; local staging paths are not shared with the worker |
| USB camera companion | Local-only; a phone connected to the browser's computer is not reachable by the cloud worker |
| SMS and voice | Not integrated or tested; no provider credentials or number are configured |

Do not set `NEXT_PUBLIC_API_URL` in the Vercel production environment. An empty value makes the browser use the same-origin authenticated proxy rather than contacting the API directly.

## Prerequisites

- A Vercel account for the Next.js web app.
- A Railway account for the API/control plane and a persistent Volume.
- A separate Linux VM with x86_64 CPU virtualization, `/dev/kvm`, Android SDK command-line tools, Android Emulator, a compatible x86_64 system image, and a JDK. Confirm that the VM provider permits nested/accelerated virtualization before paying for it.
- Node.js 22 for local build checks and the worker.
- Three independently generated secrets: `API_PROXY_SECRET`, `WORKER_TOKEN`, and `SESSION_SECRET`. Generate a secret locally, for example:

  ```sh
  node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
  ```

  Generate a new value for each secret. Never use a `NEXT_PUBLIC_` variable for a secret. The owner password must be at least 32 characters.

## Railway API

1. Deploy the repository root using the included `railway.json`. It selects `services/api/Dockerfile`.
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

1. Import the same repository into Vercel and set the project Root Directory to `apps/web`. Keep the repository root lockfile/workspaces available during install and build.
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

## Linux Android worker

1. Use a provider/VM with `/dev/kvm` and verify Android Emulator can use KVM acceleration. Do not assume that a general-purpose Railway service can run the emulator.
2. Install and configure the Android SDK, Emulator, required platform tools/system image, and JDK on that VM. Set `ANDROID_SDK_ROOT` and `JAVA_HOME` for the worker process.
3. Check out the repository on the VM, install the repository's locked Node dependencies, then set:

   | Variable | Value |
   | --- | --- |
   | `WORKER_CONTROL_URL` | Railway API HTTPS origin |
   | `WORKER_TOKEN` | Same private worker token as Railway |
   | `ANDROID_SDK_ROOT` | SDK directory on the VM |
   | `JAVA_HOME` | JDK directory on the VM |

4. Start it with `npm run start:worker`. The worker makes outbound HTTPS requests; it does not expose ADB publicly. Keep the token secret and restrict VM access.
5. Confirm the API reports the worker online before creating or starting a device. Provisioning depends on an installed compatible Android system image and sufficient VM memory, disk, and CPU.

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
