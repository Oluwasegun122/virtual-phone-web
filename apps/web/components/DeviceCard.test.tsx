import { fireEvent, render, screen } from "@testing-library/react";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";
import { describe, expect, it, vi } from "vitest";
import { DeviceCard } from "./DeviceCard";
import type { Device } from "../lib/api";

const base: Device = {
  id: "dev-1", name: "Test Phone", avd_name: "test-avd", profile_id: "pixel_2",
  system_image: "system-images;android-35;google_apis;x86_64", status: "running",
  ram_mb: 1024, storage_gb: 8, updated_at: "", last_started_at: null, owner_id: "local-admin",
};

describe("DeviceCard", () => {
  afterEach(cleanup);
  it("renders running and blocks delete for the protected real AVD", () => {
    render(<DeviceCard device={{ ...base, avd_name: "vphone-pixel2-api35" }} onAction={vi.fn()} />);
    expect(screen.getByText("running")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Delete" })).toBeDisabled();
  });
  it("renders error state", () => {
    render(<DeviceCard device={{ ...base, status: "error" }} onAction={vi.fn()} />);
    expect(screen.getByText("error")).toBeInTheDocument();
  });
  it("dispatches a start action", () => {
    const action = vi.fn();
    render(<DeviceCard device={{ ...base, status: "stopped" }} onAction={action} />);
    fireEvent.click(screen.getByRole("button", { name: "Start" }));
    expect(action).toHaveBeenCalledWith(
      expect.objectContaining({ id: "dev-1" }),
      "start",
      expect.any(Function),
    );
  });
});
