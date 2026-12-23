import { describe, expect, it } from "vitest";
import { createDeviceSchema, deviceStatuses } from "./device.js";

describe("createDeviceSchema", () => {
  it("accepts a valid Android device request", () => {
    const result = createDeviceSchema.safeParse({
      name: "Development phone",
      profileId: "pixel_2",
      systemImage: "system-images;android-35;google_apis;x86_64",
      ramMb: 1024,
      storageGb: 8,
    });

    expect(result.success).toBe(true);
  });

  it("rejects invalid names, identifiers, and resource ranges", () => {
    expect(
      createDeviceSchema.safeParse({
        name: " ",
        profileId: "../pixel",
        systemImage: "bad image",
        ramMb: 128,
      }).success,
    ).toBe(false);
  });

  it("rejects unknown fields", () => {
    expect(
      createDeviceSchema.safeParse({
        name: "Phone",
        profileId: "pixel_2",
        systemImage: "system-images;android-35;google_apis;x86_64",
        command: "not allowed",
      }).success,
    ).toBe(false);
  });

  it("exposes the lifecycle status contract", () => {
    expect(deviceStatuses).toEqual([
      "created",
      "provisioning",
      "stopped",
      "starting",
      "running",
      "stopping",
      "error",
    ]);
  });
});
