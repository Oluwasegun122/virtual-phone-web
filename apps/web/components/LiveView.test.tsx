import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../lib/api", () => ({
  api: vi.fn(async (path: string) => {
    if (path.endsWith("/screen-info")) return { width: 1080, height: 1920 };
    return { status: "accepted" };
  }),
  apiBlob: vi.fn(),
}));

import { LiveView, mapKeyboardKey, scaleScreenPoint } from "./LiveView";
import { api, apiBlob } from "../lib/api";

const start = vi.fn();

describe("LiveView", () => {
  beforeEach(() => {
    start.mockClear();
    vi.mocked(api).mockImplementation(async (path: string) => {
      if (path.endsWith("/screen-info")) return { width: 1080, height: 1920 };
      return { status: "accepted" };
    });
    vi.mocked(apiBlob).mockReset();
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("shows a stopped state and starts from the frame", () => {
    render(<LiveView deviceId="dev-1" status="stopped" onStart={start} />);
    expect(screen.getByText("Phone is stopped")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Start phone" }));
    expect(start).toHaveBeenCalledOnce();
  });

  it("shows the long-boot starting state", () => {
    render(<LiveView deviceId="dev-1" status="starting" onStart={start} />);
    expect(screen.getByText("Starting your phone")).toBeInTheDocument();
    expect(screen.getByText(/first boot can take several minutes/)).toBeInTheDocument();
    expect(apiBlob).not.toHaveBeenCalled();
  });

  it("shows an error state with a retry action", () => {
    render(<LiveView deviceId="dev-1" status="error" onStart={start} />);
    expect(screen.getByText("Phone needs attention")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Start phone" })).toBeInTheDocument();
  });

  it("renders a running image and frame timing", async () => {
    Object.defineProperty(URL, "createObjectURL", { configurable: true, value: vi.fn(() => "blob:fake-frame") });
    Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: vi.fn() });
    vi.mocked(apiBlob).mockResolvedValue({
      blob: new Blob(["png"], { type: "image/png" }),
      elapsedMs: 250,
    });
    render(<LiveView deviceId="dev-1" status="running" onStart={start} />);
    expect(await screen.findByAltText("Running Android device screen")).toBeInTheDocument();
    expect(screen.getByText("0.0 fps · 250 ms")).toBeInTheDocument();
  });

  it("scales and clamps pointer coordinates to real screen dimensions", () => {
    expect(scaleScreenPoint(150, 300, { left: 50, top: 100, width: 200, height: 400 }, { width: 1080, height: 1920 }))
      .toEqual({ x: 540, y: 960 });
    expect(scaleScreenPoint(-10, 900, { left: 50, top: 100, width: 200, height: 400 }, { width: 1080, height: 1920 }))
      .toEqual({ x: 0, y: 1919 });
  });

  it("maps supported keyboard navigation keys", () => {
    expect(mapKeyboardKey("Enter")).toBe("ENTER");
    expect(mapKeyboardKey("Backspace")).toBe("BACKSPACE");
    expect(mapKeyboardKey("Escape")).toBe("BACK");
    expect(mapKeyboardKey("a")).toBeNull();
  });

  it("sends frame navigation keys and maps Recents to APP_SWITCH", async () => {
    vi.mocked(apiBlob).mockImplementation(() => new Promise(() => undefined));
    render(<LiveView deviceId="dev-1" status="running" onStart={start} />);
    await waitFor(() => expect(api).toHaveBeenCalledWith("/api/devices/dev-1/screen-info"));
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    fireEvent.click(screen.getByRole("button", { name: "Home" }));
    fireEvent.click(screen.getByRole("button", { name: "Recents" }));
    expect(api).toHaveBeenCalledWith("/api/devices/dev-1/input", { method: "POST", body: JSON.stringify({ type: "key", key: "BACK" }) });
    expect(api).toHaveBeenCalledWith("/api/devices/dev-1/input", { method: "POST", body: JSON.stringify({ type: "key", key: "HOME" }) });
    expect(api).toHaveBeenCalledWith("/api/devices/dev-1/input", { method: "POST", body: JSON.stringify({ type: "key", key: "APP_SWITCH" }) });
  });

  it("sends tap coordinates scaled from the displayed frame", async () => {
    Object.defineProperty(URL, "createObjectURL", { configurable: true, value: vi.fn(() => "blob:scaled-frame") });
    vi.mocked(apiBlob).mockResolvedValue({ blob: new Blob(["png"]), elapsedMs: 200 });
    render(<LiveView deviceId="dev-1" status="running" onStart={start} />);
    const image = await screen.findByAltText("Running Android device screen");
    vi.spyOn(image, "getBoundingClientRect").mockReturnValue({
      left: 50, top: 100, width: 200, height: 400, right: 250, bottom: 500, x: 50, y: 100, toJSON: () => ({}),
    } as DOMRect);
    fireEvent.pointerDown(image, { clientX: 150, clientY: 300, pointerId: 1 });
    fireEvent.pointerUp(image, { clientX: 150, clientY: 300, pointerId: 1 });
    await waitFor(() => expect(api).toHaveBeenCalledWith("/api/devices/dev-1/input", {
      method: "POST",
      body: JSON.stringify({ type: "tap", x: 540, y: 960 }),
    }));
  });

  it("batches focused printable characters into one text request", async () => {
    vi.useFakeTimers();
    vi.mocked(apiBlob).mockImplementation(() => new Promise(() => undefined));
    render(<LiveView deviceId="dev-1" status="running" onStart={start} />);
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    const frame = screen.getByLabelText("Phone screen controls. Focus this area to type to the phone.");
    fireEvent.focus(frame);
    fireEvent.keyDown(frame, { key: "h" });
    fireEvent.keyDown(frame, { key: "i" });

    await act(async () => { await vi.advanceTimersByTimeAsync(150); });

    expect(api).toHaveBeenCalledWith("/api/devices/dev-1/input", {
      method: "POST",
      body: JSON.stringify({ type: "text", value: "hi" }),
    });
  });

  it("shows an inline notice for characters outside the API allowlist", async () => {
    vi.useFakeTimers();
    vi.mocked(apiBlob).mockImplementation(() => new Promise(() => undefined));
    render(<LiveView deviceId="dev-1" status="running" onStart={start} />);
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    const frame = screen.getByLabelText("Phone screen controls. Focus this area to type to the phone.");
    fireEvent.focus(frame);
    fireEvent.keyDown(frame, { key: "é" });
    expect(screen.getByText(/That character is not supported/)).toBeInTheDocument();
    expect(api).not.toHaveBeenCalledWith("/api/devices/dev-1/input", expect.anything());
  });

  it("sends supported pasted text through the input API", async () => {
    render(<LiveView deviceId="dev-1" status="running" onStart={start} />);
    fireEvent.change(screen.getByLabelText("Paste to phone"), { target: { value: "hello world" } });
    fireEvent.click(screen.getByRole("button", { name: "Paste to phone" }));
    await waitFor(() => expect(api).toHaveBeenCalledWith("/api/devices/dev-1/input", {
      method: "POST",
      body: JSON.stringify({ type: "text", value: "hello world" }),
    }));
  });

  it("shows a clear notice for unsupported pasted characters", () => {
    render(<LiveView deviceId="dev-1" status="running" onStart={start} />);
    fireEvent.change(screen.getByLabelText("Paste to phone"), { target: { value: "hello 😊" } });
    expect(screen.getByText(/Some characters are unsupported/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Paste to phone" })).toBeDisabled();
  });

  it("does not capture keyboard input unless the phone frame is focused", () => {
    render(<LiveView deviceId="dev-1" status="running" onStart={start} />);
    fireEvent.keyDown(document.body, { key: "a" });
    expect(api).not.toHaveBeenCalledWith("/api/devices/dev-1/input", expect.anything());
  });
});
