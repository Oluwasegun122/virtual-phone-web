"use client";

import { useCallback, useEffect, useRef, useState, type PointerEvent, type KeyboardEvent } from "react";
import { api, apiBlob } from "../lib/api";
import type { Device } from "../lib/api";

interface LiveViewProps {
  deviceId: string;
  status: Device["status"];
  onStart: () => void;
}

interface ScreenSize { width: number; height: number }
interface Point { x: number; y: number }
interface Rect { left: number; top: number; width: number; height: number }
type PhoneKey = "HOME" | "BACK" | "ENTER" | "BACKSPACE" | "APP_SWITCH";

const allowedTextCharacter = /^[A-Za-z0-9 .,_@:/?!-]$/;

export function scaleScreenPoint(clientX: number, clientY: number, rect: Rect, screen: ScreenSize): Point {
  return {
    x: Math.max(0, Math.min(screen.width - 1, Math.round(((clientX - rect.left) / rect.width) * screen.width))),
    y: Math.max(0, Math.min(screen.height - 1, Math.round(((clientY - rect.top) / rect.height) * screen.height))),
  };
}

export function mapKeyboardKey(key: string): PhoneKey | null {
  if (key === "Enter") return "ENTER";
  if (key === "Backspace") return "BACKSPACE";
  if (key === "Escape") return "BACK";
  return null;
}

function isAllowedText(value: string): boolean {
  return [...value].every((character) => allowedTextCharacter.test(character));
}

export function LiveView({ deviceId, status, onStart }: LiveViewProps) {
  const [imageUrl, setImageUrl] = useState("");
  const [screen, setScreen] = useState<ScreenSize | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [elapsed, setElapsed] = useState<number | null>(null);
  const [measuredFps, setMeasuredFps] = useState(0);
  const [focused, setFocused] = useState(false);
  const [text, setText] = useState("");
  const inFlight = useRef(false);
  const immediateFrame = useRef(false);
  const lastInteraction = useRef(0);
  const frames = useRef<number[]>([]);
  const dragStart = useRef<Point | null>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const bufferedText = useRef("");
  const textTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const captureRef = useRef<() => Promise<void>>(async () => undefined);
  const mounted = useRef(false);
  const [textInput, setTextInput] = useState("");
  const [pasteInput, setPasteInput] = useState("");

  const sendInput = useCallback(async (body: object) => {
    try {
      await api(`/api/devices/${deviceId}/input`, { method: "POST", body: JSON.stringify(body) });
      setError("");
      lastInteraction.current = performance.now();
      immediateFrame.current = true;
      if (!inFlight.current) void captureRef.current();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Input failed.");
    }
  }, [deviceId]);

  const flushText = useCallback(() => {
    if (textTimer.current) clearTimeout(textTimer.current);
    textTimer.current = null;
    const value = bufferedText.current;
    bufferedText.current = "";
    if (value) void sendInput({ type: "text", value });
  }, [sendInput]);

  const capture = useCallback(async () => {
    if (!mounted.current || document.hidden || inFlight.current || status !== "running") return;
    inFlight.current = true;
    immediateFrame.current = false;
    try {
      const result = await apiBlob(`/api/devices/${deviceId}/screen`);
      if (!mounted.current) return;
      const next = URL.createObjectURL(result.blob);
      setImageUrl((previous) => {
        if (previous) URL.revokeObjectURL(previous);
        return next;
      });
      setElapsed(result.elapsedMs);
      const now = performance.now();
      frames.current = [...frames.current.filter((time) => now - time < 10_000), now];
      const first = frames.current[0];
      setMeasuredFps(frames.current.length > 1 && first !== undefined ? (frames.current.length - 1) * 1000 / (now - first) : 0);
      setError("");
    } catch (caught) {
      if (mounted.current) setError(caught instanceof Error ? caught.message : "Screen capture failed.");
    } finally {
      inFlight.current = false;
      if (mounted.current && !document.hidden && status === "running") {
        const delay = immediateFrame.current
          ? 0
          : performance.now() - lastInteraction.current < 10_000
            ? 500
            : 2_000;
        if (delay === 0) void captureRef.current();
        else scheduleRef.current(delay);
      }
    }
  }, [deviceId, status]);

  const scheduleRef = useRef<(delay: number) => void>(() => undefined);
  useEffect(() => {
    captureRef.current = capture;
  }, [capture]);

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const schedule = (delay: number) => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void captureRef.current(), delay);
    };
    scheduleRef.current = schedule;
    mounted.current = true;
    lastInteraction.current = performance.now() - 10_001;

    if (status === "running") {
      setError("");
      void api<{ width: number; height: number }>(`/api/devices/${deviceId}/screen-info`)
        .then((size) => { if (active) setScreen(size); })
        .catch((caught) => { if (active) setError(caught instanceof Error ? caught.message : "Could not read screen size."); });
      schedule(0);
    }
    const visibilityChanged = () => {
      if (document.hidden) {
        if (timer) clearTimeout(timer);
      } else if (status === "running") {
        void captureRef.current();
      }
    };
    document.addEventListener("visibilitychange", visibilityChanged);
    return () => {
      active = false;
      mounted.current = false;
      if (timer) clearTimeout(timer);
      document.removeEventListener("visibilitychange", visibilityChanged);
      if (textTimer.current) clearTimeout(textTimer.current);
      bufferedText.current = "";
    };
  }, [deviceId, status]);

  const sendKey = (key: PhoneKey) => {
    setNotice("");
    void sendInput({ type: "key", key });
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const mapped = mapKeyboardKey(event.key);
    if (mapped) {
      event.preventDefault();
      sendKey(mapped);
      return;
    }
    if (event.key.length === 1) {
      event.preventDefault();
      if (!isAllowedText(event.key)) {
        setNotice("That character is not supported. Use letters, numbers, spaces, and . , - _ @ : / ? !");
        return;
      }
      setNotice("");
      bufferedText.current = `${bufferedText.current}${event.key}`.slice(-100);
      if (textTimer.current) clearTimeout(textTimer.current);
      if (bufferedText.current.length >= 100) flushText();
      else textTimer.current = setTimeout(flushText, 150);
    }
  };

  const point = (event: PointerEvent<HTMLImageElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    if (!screen || bounds.width <= 0 || bounds.height <= 0) return null;
    return scaleScreenPoint(event.clientX, event.clientY, bounds, screen);
  };
  const pointerDown = (event: PointerEvent<HTMLImageElement>) => {
    frameRef.current?.focus();
    setFocused(true);
    dragStart.current = point(event);
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };
  const pointerUp = (event: PointerEvent<HTMLImageElement>) => {
    const end = point(event);
    const start = dragStart.current;
    dragStart.current = null;
    if (!start || !end) return;
    if (Math.abs(start.x - end.x) + Math.abs(start.y - end.y) < 8) {
      void sendInput({ type: "tap", x: start.x, y: start.y });
    } else {
      void sendInput({ type: "swipe", x1: start.x, y1: start.y, x2: end.x, y2: end.y, durationMs: 250 });
    }
  };

  useEffect(() => {
    if (status !== "running" && imageUrl) {
      URL.revokeObjectURL(imageUrl);
      setImageUrl("");
    }
  }, [status, imageUrl]);

  return (
    <section className="viewer-layout" aria-label="Phone viewer">
      <div className="viewer-card">
        <div className="phone-stage">
          <div
            className="phone-frame"
            ref={frameRef}
            tabIndex={status === "running" ? 0 : -1}
            aria-label="Phone screen controls. Focus this area to type to the phone."
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            onKeyDown={handleKeyDown}
          >
            {status === "running"
              ? imageUrl
                ? <img
                    ref={imageRef}
                    className="phone-screen-image"
                    src={imageUrl}
                    alt="Running Android device screen"
                    onPointerDown={pointerDown}
                    onPointerUp={pointerUp}
                  />
                : <div className="screen-state" role="status"><div className="screen-state-inner"><div className="skeleton" style={{ width: 90, height: 90, borderRadius: "50%" }} /><h2>Connecting to phone screen</h2><p>The first screenshot can take several seconds.</p></div></div>
              : <ScreenStatus status={status} error={error} onStart={onStart} />}
          </div>
        </div>
        <div className="viewer-caption">
          <span>{focused ? "Phone keyboard focused" : "Click the screen to focus keyboard input"}</span>
          <span className="frame-badge" aria-live="polite">{elapsed === null ? "— fps · — ms" : `${measuredFps.toFixed(1)} fps · ${elapsed.toFixed(0)} ms`}</span>
        </div>
        {error && <div className="inline-notice error-text" role="alert">{error}</div>}
        <div className="phone-nav" aria-label="Phone navigation">
          <button type="button" className="button button-secondary" disabled={status !== "running"} onClick={() => sendKey("BACK")}>Back</button>
          <button type="button" className="button button-secondary" disabled={status !== "running"} onClick={() => sendKey("HOME")}>Home</button>
          <button type="button" className="button button-secondary" disabled={status !== "running"} onClick={() => sendKey("APP_SWITCH")}>Recents</button>
        </div>
      </div>
      <aside className="viewer-controls">
        <h2>Phone controls</h2>
        <p className="control-hint">Focus the phone screen, then type. Your keystrokes are sent in short batches.</p>
        <div className="inline-notice" aria-live="polite">{notice}</div>
        <label className="field-label" htmlFor="phone-text-fallback">Send text</label>
        <div className="text-fallback">
          <input
            id="phone-text-fallback"
            value={textInput}
            maxLength={100}
            onChange={(event) => {
              const value = event.target.value;
              setTextInput(value);
              setNotice(value && !isAllowedText(value)
                ? "That character is not supported. Use letters, numbers, spaces, and . , - _ @ : / ? !"
                : "");
            }}
            placeholder="Type supported text"
          />
          <button type="button" className="button" disabled={status !== "running" || textInput.length === 0 || !isAllowedText(textInput)} onClick={() => {
            void sendInput({ type: "text", value: textInput });
            setTextInput("");
          }}>Send</button>
        </div>
        <label className="field-label" htmlFor="phone-paste">Paste to phone</label>
        <textarea
          id="phone-paste"
          className="paste-input"
          value={pasteInput}
          maxLength={100}
          onChange={(event) => {
            const value = event.target.value;
            setPasteInput(value);
            setNotice(value && !isAllowedText(value)
              ? "Some characters are unsupported. Use letters, numbers, spaces, and . , - _ @ : / ? !"
              : "");
          }}
          placeholder="Paste up to 100 supported characters"
        />
        <button
          type="button"
          className="button button-secondary"
          disabled={status !== "running" || pasteInput.length === 0 || !isAllowedText(pasteInput)}
          onClick={() => {
            void sendInput({ type: "text", value: pasteInput });
            setPasteInput("");
          }}
        >Paste to phone</button>
        <p className="control-hint">Low-rate screenshots, not video. Captures slow to about 0.5 fps when idle.</p>
      </aside>
    </section>
  );
}

function ScreenStatus({ status, error, onStart }: { status: Device["status"]; error: string; onStart: () => void }) {
  const title = status === "starting" ? "Starting your phone" : status === "error" ? "Phone needs attention" : "Phone is stopped";
  const message = status === "starting"
    ? "A first boot can take several minutes. This screen updates when the device is ready."
    : status === "error"
      ? error || "The last phone operation did not complete successfully."
      : "Start the device to open its in-browser phone screen.";
  return <div className="screen-state"><div className="screen-state-inner"><div className="empty-illustration" aria-hidden="true">▯</div><h2>{title}</h2><p>{message}</p>{status !== "starting" && <button className="button" type="button" onClick={onStart}>Start phone</button>}</div></div>;
}
