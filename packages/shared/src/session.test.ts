import { describe, expect, it } from "vitest";
import { createAdminSession, verifyAdminSession } from "./session.js";

const secret = "session-secret-for-tests-0123456789";

describe("admin session tokens", () => {
  it("accepts a signed unexpired token and rejects changed or expired tokens", () => {
    const now = Date.UTC(2026, 11, 23, 8, 0, 0);
    const token = createAdminSession(secret, now);
    expect(verifyAdminSession(token, secret, now)).toBe(true);
    expect(verifyAdminSession(token, secret, now + 13 * 60 * 60 * 1000)).toBe(false);
    expect(verifyAdminSession(`${token.slice(0, -1)}x`, secret, now)).toBe(false);
    expect(verifyAdminSession(token, "wrong-secret-which-is-long-enough-123", now)).toBe(false);
  });

  it("rejects malformed or weak session secrets", () => {
    expect(() => createAdminSession("weak")).toThrow("at least 32 bytes");
    expect(verifyAdminSession(undefined, secret)).toBe(false);
    expect(verifyAdminSession("1.not-a-signature", secret)).toBe(false);
  });
});
