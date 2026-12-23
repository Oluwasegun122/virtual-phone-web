import { createHmac, timingSafeEqual } from "node:crypto";

const sessionLifetimeSeconds = 12 * 60 * 60;

function assertSessionSecret(secret: string): void {
  if (Buffer.byteLength(secret) < 32) {
    throw new Error("SESSION_SECRET must contain at least 32 bytes.");
  }
}

function signature(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

export function createAdminSession(secret: string, now = Date.now()): string {
  assertSessionSecret(secret);
  const expiresAt = Math.floor(now / 1000) + sessionLifetimeSeconds;
  const payload = `v1.${expiresAt}`;
  return `${expiresAt}.${signature(payload, secret)}`;
}

export function verifyAdminSession(
  token: string | undefined,
  secret: string | undefined,
  now = Date.now(),
): boolean {
  if (!token || !secret || Buffer.byteLength(secret) < 32) return false;
  const match = /^([0-9]{10})\.([A-Za-z0-9_-]{43})$/.exec(token);
  if (!match) return false;
  const expiresAt = Number(match[1]);
  const currentTime = Math.floor(now / 1000);
  if (expiresAt <= currentTime || expiresAt > currentTime + sessionLifetimeSeconds + 60) {
    return false;
  }
  const expected = Buffer.from(signature(`v1.${expiresAt}`, secret));
  const provided = Buffer.from(match[2]!);
  return expected.length === provided.length && timingSafeEqual(expected, provided);
}
