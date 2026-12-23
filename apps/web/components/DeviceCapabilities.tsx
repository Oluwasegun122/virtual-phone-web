"use client";

import { useState } from "react";
import { apiBase } from "../lib/api";

const safeName = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;

export function DeviceCapabilities({ deviceId, running }: { deviceId: string; running: boolean }) {
  const [message, setMessage] = useState("");
  const [packages, setPackages] = useState<string[] | null>(null);
  const [busy, setBusy] = useState("");
  const [downloadName, setDownloadName] = useState("");

  const upload = async (file: File, route: string, limit: number, label: string) => {
    if (file.size === 0 || file.size > limit) {
      setMessage(`${label} must be between 1 byte and ${Math.floor(limit / 1024 / 1024)} MB.`);
      return;
    }
    if (label === "APK" && !file.name.toLowerCase().endsWith(".apk")) {
      setMessage("Choose a file with the .apk extension.");
      return;
    }
    setBusy(label);
    setMessage("");
    try {
      const response = await fetch(`${apiBase}/api/devices/${deviceId}/${route}`, {
        method: "POST",
        headers: { "Content-Type": "application/octet-stream" },
        body: file,
      });
      const result = await response.json().catch(() => ({})) as { error?: string; status?: string };
      if (!response.ok) throw new Error(result.error ?? `${label} request failed (${response.status}).`);
      setMessage(result.status === "installed" ? "APK installed." : "File uploaded to Download.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : `${label} request failed.`);
    } finally {
      setBusy("");
    }
  };

  const loadPackages = async () => {
    setBusy("packages");
    setMessage("");
    try {
      const response = await fetch(`${apiBase}/api/devices/${deviceId}/packages`, { cache: "no-store" });
      const result = await response.json() as { packages?: string[]; error?: string };
      if (!response.ok) throw new Error(result.error ?? "Could not list packages.");
      setPackages(result.packages ?? []);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not list packages.");
    } finally {
      setBusy("");
    }
  };

  const download = async () => {
    if (!safeName.test(downloadName)) {
      setMessage("Use a simple filename without folders or path separators.");
      return;
    }
    setBusy("download");
    setMessage("");
    try {
      const response = await fetch(`${apiBase}/api/devices/${deviceId}/files/${encodeURIComponent(downloadName)}`);
      if (!response.ok) {
        const result = await response.json().catch(() => ({})) as { error?: string };
        throw new Error(result.error ?? `Download failed (${response.status}).`);
      }
      const url = URL.createObjectURL(await response.blob());
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = downloadName;
      anchor.click();
      URL.revokeObjectURL(url);
      setMessage("Download started.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Download failed.");
    } finally {
      setBusy("");
    }
  };

  return (
    <section className="surface-card capabilities-tools" aria-label="Device capabilities">
      <h2>Capabilities</h2>
      <p className="control-hint">Available only while this device is running. Uploads are sent to the local API.</p>
      {!running && <p className="inline-notice">Start the phone to use these tools.</p>}
      <div className="capability-tool-grid">
        <div className="capability-tool">
          <label className="field-label" htmlFor="apk-file">Install APK (max 150 MB)</label>
          <input id="apk-file" type="file" accept=".apk,application/vnd.android.package-archive" disabled={!running || busy !== ""} onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void upload(file, "apk?filename=" + encodeURIComponent(file.name), 150 * 1024 * 1024, "APK");
            event.currentTarget.value = "";
          }} />
        </div>
        <div className="capability-tool">
          <label className="field-label" htmlFor="transfer-file">Upload to phone Download (max 100 MB)</label>
          <input id="transfer-file" type="file" disabled={!running || busy !== ""} onChange={(event) => {
            const file = event.target.files?.[0];
            if (!file) return;
            if (!safeName.test(file.name)) setMessage("Use a simple filename without folders or path separators.");
            else void upload(file, `files?name=${encodeURIComponent(file.name)}`, 100 * 1024 * 1024, "File");
            event.currentTarget.value = "";
          }} />
        </div>
        <div className="capability-tool">
          <label className="field-label" htmlFor="download-name">Download from phone Download</label>
          <div className="text-fallback">
            <input id="download-name" value={downloadName} onChange={(event) => setDownloadName(event.target.value)} placeholder="filename.ext" disabled={!running || busy !== ""} />
            <button type="button" className="button button-secondary" disabled={!running || busy !== ""} onClick={() => void download()}>{busy === "download" ? "Downloading…" : "Download"}</button>
          </div>
        </div>
        <div className="capability-tool">
          <span className="field-label">Installed third-party apps</span>
          <button type="button" className="button button-secondary" disabled={!running || busy !== ""} onClick={() => void loadPackages()}>{busy === "packages" ? "Loading…" : "List packages"}</button>
          {packages && <ul className="package-list">{packages.length ? packages.map((name) => <li key={name}>{name}</li>) : <li>No third-party packages found.</li>}</ul>}
        </div>
      </div>
      {message && <p className="inline-notice" role="status">{message}</p>}
    </section>
  );
}
