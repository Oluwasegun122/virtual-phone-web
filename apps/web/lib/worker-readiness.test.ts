import { describe, expect, it, vi } from "vitest";
import {
  readinessMessage,
  waitForHostReadiness,
  type HostReadiness,
} from "./worker-readiness";

const ready: HostReadiness = {
  disk: { freeMb: 10_000 },
  thresholds: { freeRamMb: 500, freeDiskMb: 3_072, maxConcurrentDevices: 1 },
  startAllowed: true,
  reason: null,
  worker: { online: true },
};

describe("phone worker readiness", () => {
  it("explains offline worker and unavailable capacity states", () => {
    expect(readinessMessage({ ...ready, worker: { online: false } }, "create"))
      .toContain("Waiting for your PC's Android worker");
    expect(readinessMessage({ ...ready, startAllowed: false, reason: "low RAM" }, "start"))
      .toContain("low RAM");
    expect(readinessMessage({ ...ready, disk: { freeMb: 2000 } }, "create"))
      .toContain("3072 MB required");
    expect(readinessMessage(ready, "start")).toBeNull();
  });

  it("rechecks the host until the worker and requested capacity are ready", async () => {
    const getHost = vi.fn<() => Promise<HostReadiness>>()
      .mockResolvedValueOnce({ ...ready, worker: { online: false } })
      .mockResolvedValueOnce({ ...ready, startAllowed: false, reason: "waiting for RAM" })
      .mockResolvedValueOnce(ready);
    const onWaiting = vi.fn();

    await waitForHostReadiness(getHost, "start", onWaiting, {
      intervalMs: 1,
      timeoutMs: 1000,
    });

    expect(getHost).toHaveBeenCalledTimes(3);
    expect(onWaiting).toHaveBeenNthCalledWith(1, expect.stringContaining("worker to connect"));
    expect(onWaiting).toHaveBeenNthCalledWith(2, expect.stringContaining("waiting for RAM"));
  });

  it("stops waiting and explains when the readiness deadline expires", async () => {
    vi.useFakeTimers();
    const getHost = vi.fn<() => Promise<HostReadiness>>()
      .mockResolvedValue({ ...ready, worker: { online: false } });
    const waiting = waitForHostReadiness(getHost, "worker", undefined, {
      intervalMs: 100,
      timeoutMs: 250,
    });
    const rejected = expect(waiting).rejects.toThrow("Still unavailable after 1 minute.");

    await vi.advanceTimersByTimeAsync(250);
    await rejected;
    expect(getHost).toHaveBeenCalled();
    vi.useRealTimers();
  });
});
