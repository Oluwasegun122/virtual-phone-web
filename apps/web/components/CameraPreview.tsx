"use client";

import { useEffect, useRef, useState } from "react";
import { api, apiBlob } from "../lib/api";

interface PairResponse {
  token: string;
  endpoint: string;
  mode: "usb" | "network";
  expiresInSeconds: number;
}

type BarcodeDetectorLike = {
  detect(source: ImageBitmapSource): Promise<Array<{ rawValue: string }>>;
};

type BarcodeDetectorConstructor = new (options: { formats: string[] }) => BarcodeDetectorLike;

export function CameraPreview() {
  const [pairing, setPairing] = useState<PairResponse | null>(null);
  const [frameUrl, setFrameUrl] = useState<string | null>(null);
  const [frameMs, setFrameMs] = useState<number | null>(null);
  const [fps, setFps] = useState(0);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [qrValue, setQrValue] = useState("");
  const image = useRef<HTMLImageElement>(null);
  const previousFrameAt = useRef<number | null>(null);
  const inFlight = useRef(false);
  const token = pairing?.token;

  useEffect(() => {
    if (!pairing) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      if (!active) return;
      if (document.visibilityState === "hidden" || inFlight.current) {
        timer = setTimeout(poll, 500);
        return;
      }
      inFlight.current = true;
      try {
        const result = await apiBlob("/api/camera/frame", "image/jpeg");
        if (!active) return;
        const nextUrl = URL.createObjectURL(result.blob);
        setFrameUrl((previous) => {
          if (previous) URL.revokeObjectURL(previous);
          return nextUrl;
        });
        const now = performance.now();
        const last = previousFrameAt.current;
        setFps(last === null ? 0 : Math.round(1000 / (now - last) * 10) / 10);
        previousFrameAt.current = now;
        setFrameMs(Math.round(result.elapsedMs));
        setNotice("");
      } catch (error) {
        if (active && !String(error).includes("No camera frame is available yet")) {
          setNotice(error instanceof Error ? error.message : "Camera frame request failed.");
        }
      } finally {
        inFlight.current = false;
        if (active) timer = setTimeout(poll, 500);
      }
    };
    void poll();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [pairing]);

  useEffect(() => () => {
    if (frameUrl) URL.revokeObjectURL(frameUrl);
  }, [frameUrl]);

  const pair = async () => {
    setBusy(true);
    setNotice("");
    try {
      const result = await api<PairResponse>("/api/camera/pair", { method: "POST", body: "{}" });
      setPairing(result);
      setNotice(result.mode === "network"
        ? "Secure cloud pairing is ready. Enter the connection details below in the companion app."
        : "USB pairing is ready. Enter the connection details below in the companion app.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not pair the camera companion.");
    } finally {
      setBusy(false);
    }
  };

  const stop = async () => {
    if (!pairing) return;
    setBusy(true);
    try {
      await api("/api/camera/stop", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      setPairing(null);
      setFrameUrl((previous) => {
        if (previous) URL.revokeObjectURL(previous);
        return null;
      });
      setQrValue("");
      setNotice("Camera session stopped.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not stop the camera session.");
    } finally {
      setBusy(false);
    }
  };

  const scanQr = async () => {
    const Detector = (globalThis as typeof globalThis & {
      BarcodeDetector?: BarcodeDetectorConstructor;
    }).BarcodeDetector;
    if (!Detector || !image.current || !frameUrl) {
      setNotice("QR scanning is not supported by this browser, or no camera frame is available.");
      return;
    }
    try {
      const results = await new Detector({ formats: ["qr_code"] }).detect(image.current);
      setQrValue(results[0]?.rawValue ?? "");
      setNotice(results.length ? "QR code found. Review it below; nothing was opened automatically." : "No QR code found in the current frame.");
    } catch (error) {
      setNotice(error instanceof Error ? `QR scan failed: ${error.message}` : "QR scan failed.");
    }
  };

  return (
    <div>
      <header className="page-heading">
        <div>
          <div className="eyebrow">On-demand phone camera bridge</div>
          <h1>Camera &amp; QR</h1>
          <p>Preview your Android phone’s camera in this browser and scan a QR code only when you choose.</p>
        </div>
      </header>
      <div className="camera-layout">
        <section className="camera-preview-card" aria-label="Phone camera preview">
          <div className="camera-preview">
            {frameUrl
              ? <img ref={image} src={frameUrl} alt="Live camera preview from the paired Android phone" />
              : <div className="camera-empty"><span aria-hidden="true">▣</span><strong>{pairing ? "Waiting for companion" : "Camera not connected"}</strong><span>Frames appear here while the companion is open and streaming.</span></div>}
          </div>
          <div className="viewer-caption">
            <span>{frameUrl ? "Phone camera preview" : pairing ? "Pairing is ready" : "No active camera session"}</span>
            <span className="frame-badge">{frameUrl ? `${fps.toFixed(1)} fps · ${frameMs} ms` : "— fps · — ms"}</span>
          </div>
          <div className="camera-actions">
            {!pairing
              ? <button className="button" type="button" onClick={() => void pair()} disabled={busy}>{busy ? "Pairing…" : "Pair phone camera"}</button>
              : <button className="button button-danger" type="button" onClick={() => void stop()} disabled={busy}>{busy ? "Stopping…" : "Stop camera"}</button>}
            <button className="button button-secondary" type="button" onClick={() => void scanQr()} disabled={!frameUrl}>Scan current frame for QR</button>
          </div>
          {qrValue && <div className="qr-result"><strong>QR content</strong><code>{qrValue}</code><button className="button button-small button-secondary" type="button" onClick={() => void navigator.clipboard?.writeText(qrValue)}>Copy</button></div>}
          {notice && <p className="camera-notice" role="status">{notice}</p>}
        </section>
        <aside className="camera-help surface-card">
          <h2>Connect your phone</h2>
          {pairing?.mode === "network" ? <ol>
            <li>Download and install the <a href="/downloads/vatural-camera-bridge.apk">Android camera companion APK</a> on your phone.</li>
            <li>Choose <strong>Pair phone camera</strong>, then enter the upload URL and one-time token below in the companion.</li>
            <li>Allow camera permission and start preview. Keep the companion open in the foreground; your phone needs internet access.</li>
            <li>Use <strong>Stop camera</strong> here or in the companion when finished.</li>
          </ol> : <ol>
            <li>Connect one Android phone to this computer by USB and authorize its ADB prompt.</li>
            <li>Choose <strong>Pair phone camera</strong> here.</li>
            <li>Open the companion app on your phone, enter the upload URL and one-time token below, then start preview.</li>
            <li>Use <strong>Stop camera</strong> when finished.</li>
          </ol>}
          {pairing && <div className="field camera-token">
            <span className="field-label">Companion upload URL</span><code>{pairing.endpoint}</code>
            <span className="field-label">One-time pairing token</span><code>{pairing.token}</code>
            <span className="field-hint">Enter these two values only in your own companion app. Pairing expires if no frame arrives within two minutes. Frames are held in memory and not saved.</span>
          </div>}
          <p className="field-hint">The signed-in dashboard works from Windows, Mac, or another computer. In cloud mode, the phone sends frames over HTTPS through the dashboard to the API, so same Wi-Fi is not required (internet access is). The API stores only the latest frame in memory. Camera access stops when the companion leaves the foreground. This preview is not injected into emulator apps.</p>
        </aside>
      </div>
    </div>
  );
}
