import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createAdminSession } from "@vsp/shared";
import { proxy } from "./proxy";

const sessionSecret = "session-secret-for-proxy-tests-012345";
const serviceSecret = "proxy-secret-for-proxy-tests-0123456789";

describe("public deployment proxy", () => {
  beforeEach(() => {
    process.env.PUBLIC_DEPLOYMENT_AUTH = "true";
    process.env.API_ORIGIN = "https://api.example";
    process.env.API_PROXY_SECRET = serviceSecret;
    process.env.SESSION_SECRET = sessionSecret;
  });

  afterEach(() => {
    delete process.env.PUBLIC_DEPLOYMENT_AUTH;
    delete process.env.API_ORIGIN;
    delete process.env.API_PROXY_SECRET;
    delete process.env.SESSION_SECRET;
    delete process.env.VERCEL;
  });

  it("redirects unauthenticated page requests to sign-in", () => {
    const response = proxy(new NextRequest("https://dashboard.example/devices/dev-1"));

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("https://dashboard.example/login?next=%2Fdevices%2Fdev-1");
  });

  it("rejects unauthenticated API requests and hides worker routes", () => {
    const apiResponse = proxy(new NextRequest("https://dashboard.example/api/devices"));
    const workerResponse = proxy(new NextRequest("https://dashboard.example/api/worker/poll", {
      method: "POST",
    }));

    expect(apiResponse.status).toBe(401);
    expect(workerResponse.status).toBe(404);
  });

  it("fails closed when a Vercel deployment omits the authentication switch", () => {
    process.env.VERCEL = "1";
    delete process.env.PUBLIC_DEPLOYMENT_AUTH;
    const response = proxy(new NextRequest("https://dashboard.example/"));

    expect(response.status).toBe(503);
  });

  it("adds the private service token only for a valid signed session", () => {
    const request = new NextRequest("https://dashboard.example/api/devices?limit=10", {
      headers: {
        authorization: "Bearer user-supplied-token",
      },
    });
    request.cookies.set("vphone_session", createAdminSession(sessionSecret));
    request.headers.set("cookie", "vphone_session=browser-session");
    const response = proxy(request);

    expect(response.headers.get("x-middleware-rewrite"))
      .toBe("https://api.example/api/devices?limit=10");
    expect(response.headers.get("x-middleware-request-x-vphone-service-token"))
      .toBe(serviceSecret);
    expect(response.headers.get("x-middleware-request-cookie")).toBeNull();
    expect(response.headers.get("x-middleware-request-authorization")).toBeNull();
  });

  it("allows only scoped companion uploads without a browser session", () => {
    const upload = proxy(new NextRequest("https://dashboard.example/api/camera/companion/frame", {
      method: "POST",
      headers: { "content-type": "image/jpeg", authorization: "Bearer one-time-token" },
      body: new Uint8Array([0xff, 0xd8, 0xff, 0xd9]),
    }));
    const status = proxy(new NextRequest("https://dashboard.example/api/camera/companion/frame"));

    expect(upload.status).toBe(200);
    expect(upload.headers.get("x-middleware-rewrite"))
      .toBe("https://api.example/api/camera/companion/frame");
    expect(upload.headers.get("x-middleware-request-x-vphone-service-token"))
      .toBe(serviceSecret);
    expect(upload.headers.get("x-middleware-request-authorization"))
      .toBe("Bearer one-time-token");
    expect(status.status).toBe(401);
  });

  it("preserves the camera stop token only after validating the browser session", () => {
    const request = new NextRequest("https://dashboard.example/api/camera/stop", {
      method: "POST",
      headers: { authorization: "Bearer one-time-token" },
    });
    request.cookies.set("vphone_session", createAdminSession(sessionSecret));
    const response = proxy(request);

    expect(response.status).toBe(200);
    expect(response.headers.get("x-middleware-request-authorization")).toBe("Bearer one-time-token");
    expect(response.headers.get("x-middleware-request-x-vphone-service-token")).toBe(serviceSecret);
  });

  it("does not add the private service token to login requests", () => {
    const response = proxy(new NextRequest("https://dashboard.example/api/auth/login", {
      method: "POST",
    }));

    expect(response.headers.get("x-middleware-rewrite"))
      .toBe("https://api.example/api/auth/login");
    expect(response.headers.get("x-middleware-request-x-vphone-service-token")).toBeNull();
  });
});
