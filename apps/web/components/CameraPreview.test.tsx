import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../lib/api", () => ({
  api: vi.fn(),
  apiBlob: vi.fn(() => new Promise(() => undefined)),
}));

import { CameraPreview } from "./CameraPreview";
import { api, apiBlob } from "../lib/api";

describe("CameraPreview", () => {
  beforeEach(() => {
    vi.mocked(api).mockReset();
    vi.mocked(apiBlob).mockReset().mockImplementation(() => new Promise(() => undefined));
  });

  afterEach(() => cleanup());

  it("pairs the cloud phone companion and stops the bridge with its token", async () => {
    vi.mocked(api).mockResolvedValueOnce({
      token: "camera-token",
      endpoint: "https://dashboard.example/api/camera/companion/frame",
      mode: "network",
      expiresInSeconds: 120,
    });
    vi.mocked(api).mockResolvedValueOnce({ stopped: true });

    render(<CameraPreview />);
    fireEvent.click(screen.getByRole("button", { name: "Pair phone camera" }));
    expect(await screen.findByText("camera-token")).toBeInTheDocument();
    expect(screen.getByText("https://dashboard.example/api/camera/companion/frame")).toBeInTheDocument();
    await waitFor(() => expect(apiBlob).toHaveBeenCalledWith("/api/camera/frame", "image/jpeg"));

    fireEvent.click(screen.getByRole("button", { name: "Stop camera" }));
    await waitFor(() => expect(api).toHaveBeenLastCalledWith("/api/camera/stop", {
      method: "POST",
      headers: { Authorization: "Bearer camera-token" },
    }));
    expect(await screen.findByText("Camera session stopped.")).toBeInTheDocument();
  });

  it("does not automatically open QR content", () => {
    render(<CameraPreview />);
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Scan current frame for QR" })).toBeDisabled();
  });
});
