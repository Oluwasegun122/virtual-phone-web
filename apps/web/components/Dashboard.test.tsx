import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../lib/api", async () => {
  const actual = await vi.importActual<typeof import("../lib/api")>("../lib/api");
  return {
    ...actual,
    api: vi.fn(async (path: string) => {
      if (path === "/api/devices") return { devices: [] };
      if (path === "/api/host") return {
        ram: { availableMb: 1000, freeMb: 346, totalMb: 16000 },
        disk: { freeMb: 7000 },
        thresholds: { freeRamMb: 2048, freeDiskMb: 3072, maxConcurrentDevices: 1 },
        startAllowed: false,
        reason: "Refusing start: available RAM is 1000 MB; minimum is 2048 MB.",
      };
      throw new Error(`Unexpected ${path}`);
    }),
  };
});

import Dashboard from "../app/page";
import { api } from "../lib/api";

describe("Dashboard key states", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("renders empty list and resource-blocked host state", async () => {
    render(<Dashboard />);
    expect(await screen.findByText("No phones yet")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText(/available RAM is 1000 MB/)).toBeInTheDocument());
  });

  it("explains an unavailable API and retries after 10 seconds", async () => {
    vi.mocked(api).mockRejectedValueOnce(new Error("network down"));
    const interval = vi.spyOn(globalThis, "setInterval");

    render(<Dashboard />);

    expect(await screen.findByText(/API unavailable: network down/)).toBeInTheDocument();
    expect(screen.getByText(/Retrying in 10 seconds/)).toBeInTheDocument();
    await waitFor(() => {
      expect(interval.mock.calls.some(([, delay]) => delay === 10_000)).toBe(true);
    });
  });

  it("does not warn about a blocked new-start gate while a device is already running", async () => {
    vi.mocked(api).mockImplementation(async (path: string) => {
      if (path === "/api/devices") {
        return {
          devices: [{
            id: "dev-running",
            name: "Running phone",
            avd_name: "running-phone",
            profile_id: "pixel_2",
            system_image: "system-images;android-35;google_apis;x86_64",
            status: "running",
            ram_mb: 1024,
            storage_gb: 8,
            updated_at: new Date().toISOString(),
            last_started_at: null,
            owner_id: "local-admin",
          }],
        } as never;
      }
      if (path === "/api/host") return {
        ram: { availableMb: 1000, freeMb: 346, totalMb: 16000 },
        disk: { freeMb: 7000 },
        thresholds: { freeRamMb: 2048, freeDiskMb: 3072, maxConcurrentDevices: 1 },
        startAllowed: false,
        reason: "Refusing start: available RAM is 1000 MB; minimum is 2048 MB.",
      } as never;
      throw new Error(`Unexpected ${path}`);
    });

    render(<Dashboard />);

    expect(await screen.findByText(/This gate applies only to new starts/)).toBeInTheDocument();
    expect(screen.getByText("Start gate (applies to new starts):")).toBeInTheDocument();
    expect(screen.queryByText(/Refusing start:/)).not.toBeInTheDocument();
  });

  it("explains that the PC worker must connect before cloud phone actions can run", async () => {
    vi.mocked(api).mockImplementation(async (path: string) => {
      if (path === "/api/devices") return { devices: [] } as never;
      if (path === "/api/host") return {
        ram: { availableMb: 0, freeMb: 0, totalMb: 0 },
        disk: { freeMb: 0 },
        thresholds: { freeRamMb: 500, freeDiskMb: 3072, maxConcurrentDevices: 1 },
        startAllowed: false,
        reason: "Android worker is offline.",
        worker: { online: false },
      } as never;
      throw new Error(`Unexpected ${path}`);
    });

    render(<Dashboard />);

    expect(await screen.findByText("PC worker offline")).toBeInTheDocument();
    expect(screen.getByText(/Configure it to start automatically when you sign in/)).toBeInTheDocument();
  });
});
