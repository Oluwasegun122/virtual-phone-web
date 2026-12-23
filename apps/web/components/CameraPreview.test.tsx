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

  it("pairs the USB phone and stops the bridge with its token", async () => {
    vi.mocked(api).mockResolvedValueOnce({
      token: "camera-token",
      endpoint: "http://127.0.0.1:3001/api/camera/frame",
      expiresInSeconds: 120,
    });
    vi.mocked(api).mockResolvedValueOnce({ stopped: true });

    render(<CameraPreview />);
    fireEvent.click(screen.getByRole("button", { name: "Pair USB phone" }));
    expect(await screen.findByText("camera-token")).toBeInTheDocument();
    await waitFor(() => expect(apiBlob).toHaveBeenCalledWith("/api/camera/frame", "image/jpeg"));

    fireEvent.click(screen.getByRole("button", { name: "Stop camera" }));
    await waitFor(() => expect(api).toHaveBeenLastCalledWith("/api/camera/stop", {
      method: "POST",
      headers: { Authorization: "Bearer camera-token" },
    }));
    expect(await screen.findByText("Camera session stopped and the USB reverse mapping was removed.")).toBeInTheDocument();
  });

  it("does not automatically open QR content", () => {
    render(<CameraPreview />);
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Scan current frame for QR" })).toBeDisabled();
  });
});
