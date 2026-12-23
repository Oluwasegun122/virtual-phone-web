import { verifyAdminSession } from "../../packages/shared/src/session";
import { NextRequest, NextResponse } from "next/server";

const sessionCookie = "vphone_session";

function isAuthenticated(request: NextRequest): boolean {
  return verifyAdminSession(
    request.cookies.get(sessionCookie)?.value,
    process.env.SESSION_SECRET,
  );
}

function apiOrigin(): URL {
  const configured = process.env.API_ORIGIN;
  if (!configured) throw new Error("API_ORIGIN is not configured.");
  const origin = new URL(configured);
  if (origin.protocol !== "https:" &&
    !(origin.protocol === "http:" && ["localhost", "127.0.0.1"].includes(origin.hostname))) {
    throw new Error("API_ORIGIN must use HTTPS outside local development.");
  }
  if (origin.username || origin.password || origin.search || origin.hash) {
    throw new Error("API_ORIGIN must be a plain origin without credentials, query, or fragment.");
  }
  return origin;
}

export function proxy(request: NextRequest) {
  if (process.env.VERCEL === "1" && process.env.PUBLIC_DEPLOYMENT_AUTH !== "true") {
    return NextResponse.json({ error: "Public deployment authentication is not enabled." }, { status: 503 });
  }
  if (process.env.PUBLIC_DEPLOYMENT_AUTH !== "true") return NextResponse.next();

  let target: URL;
  try {
    if (!process.env.SESSION_SECRET || Buffer.byteLength(process.env.SESSION_SECRET) < 32) {
      throw new Error("SESSION_SECRET must contain at least 32 bytes.");
    }
    if (!process.env.API_PROXY_SECRET || process.env.API_PROXY_SECRET.length < 32) {
      throw new Error("API_PROXY_SECRET must contain at least 32 characters.");
    }
    target = apiOrigin();
  } catch (error) {
    return NextResponse.json({
      error: error instanceof Error ? error.message : "Public deployment is not configured.",
    }, { status: 503 });
  }

  const pathname = request.nextUrl.pathname;
  if (pathname.startsWith("/api/worker/")) {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }

  if (pathname.startsWith("/api/")) {
    const publicCameraCompanionRoute = request.method === "POST" &&
      ["/api/camera/companion/frame", "/api/camera/companion/stop"].includes(pathname);
    const cameraTokenRoute = request.method === "POST" &&
      ["/api/camera/stop", "/api/camera/companion/frame", "/api/camera/companion/stop"].includes(pathname);
    if (!pathname.startsWith("/api/auth/") && !publicCameraCompanionRoute && !isAuthenticated(request)) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const serviceToken = process.env.API_PROXY_SECRET;
    if (!serviceToken) return NextResponse.json({ error: "Public API proxy is not configured." }, { status: 503 });
    const upstreamUrl = new URL(`${pathname}${request.nextUrl.search}`, target);
    const headers = new Headers(request.headers);
    headers.delete("cookie");
    if (!cameraTokenRoute) headers.delete("authorization");
    if (pathname !== "/api/auth/login" && pathname !== "/api/auth/logout") {
      headers.set("x-vphone-service-token", serviceToken);
    } else {
      headers.delete("x-vphone-service-token");
    }
    headers.delete("host");
    return NextResponse.rewrite(upstreamUrl, { request: { headers } });
  }

  if (pathname === "/login") {
    return isAuthenticated(request)
      ? NextResponse.redirect(new URL("/", request.url))
      : NextResponse.next();
  }

  if (!isAuthenticated(request)) {
    const login = new URL("/login", request.url);
    login.searchParams.set("next", pathname);
    return NextResponse.redirect(login);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|svg|ico)$).*)"],
};
