# Virtual Phone Web

The private Next.js frontend for the Virtual Smartphone Platform. This repository is `virtual-phone-web`; the API, Android manager, and cloud worker live in the separate [`virtual-phone` backend repository](https://github.com/Oluwasegun122/virtual-phone).

## Run locally

From the repository root:

```sh
npm ci
npm run dev -w @vsp/web
```

The local API defaults to `http://127.0.0.1:3001`. To run against a different API in local development, set `NEXT_PUBLIC_API_URL`.

## Deploy to Vercel

Import this repository and set its Root Directory to `apps/web`. Keep the repository root lockfile available to the install/build commands. Configure:

- `PUBLIC_DEPLOYMENT_AUTH=true`
- `NEXT_PUBLIC_PUBLIC_DEPLOYMENT_AUTH=true`
- `API_ORIGIN=https://<your-railway-api-domain>` (origin only)
- `API_PROXY_SECRET` (same secret configured on the backend)
- `SESSION_SECRET` (same secret configured on the backend)

Leave `NEXT_PUBLIC_API_URL` unset in production. The server-side proxy validates the owner session and forwards protected requests to the backend. Do not expose private secrets through `NEXT_PUBLIC_*`.

For Railway, Linux/KVM worker, security, and capability setup, follow the backend repository's [deployment guide](https://github.com/Oluwasegun122/virtual-phone/blob/master/DEPLOYMENT.md).

After sign-in, use the app's **Connection guide** for the downloadable Android camera companion and cross-device setup. The camera companion relays frames over HTTPS; the browser computer and Android phone do not need to be on the same Wi-Fi, but the phone must have internet access.

## Verification status

Automated frontend tests and a local production build pass in the source workspace. Vercel deployment and remote-worker browser operation have not yet been tested. SMS and voice are not implemented.
