"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api, type Device } from "../../../lib/api";
import { LiveView } from "../../../components/LiveView";
import { DeviceCapabilities } from "../../../components/DeviceCapabilities";

interface DeviceLog { id: number; action: string; result: string; created_at: string }

export default function DeviceDetail({ params }: { params: Promise<{ id: string }> }) {
  const [id, setId] = useState("");
  const [device, setDevice] = useState<Device | null>(null);
  const [logs, setLogs] = useState<DeviceLog[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState("");
  const [toast, setToast] = useState<{ message: string; tone: "success" | "error" } | null>(null);

  useEffect(() => { void params.then((value) => setId(value.id)); }, [params]);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const [detail, logResult] = await Promise.all([
        api<{ device: Device }>(`/api/devices/${id}`),
        api<{ logs: DeviceLog[] }>(`/api/devices/${id}/logs`),
      ]);
      setDevice(detail.device);
      setLogs(logResult.logs);
      setError("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not load device.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (!device || !["starting", "stopping"].includes(device.status)) return;
    const timer = setInterval(() => void load(), 3000);
    return () => clearInterval(timer);
  }, [device, load]);

  const action = async (_device: Device, kind: "start" | "stop" | "restart" | "delete") => {
    if (!device) return;
    if (kind === "delete") {
      setToast({ message: "Delete is available from the dashboard.", tone: "error" });
      return;
    }
    setPending(kind);
    try {
      await api(`/api/devices/${device.id}/${kind}`, { method: "POST", body: "{}" });
      setToast({ message: `${device.name}: ${kind} request accepted.`, tone: "success" });
      await load();
    } catch (caught) {
      setToast({ message: caught instanceof Error ? caught.message : `Could not ${kind} device.`, tone: "error" });
    } finally {
      setPending("");
    }
  };

  if (loading) return <div className="device-list" aria-label="Loading device"><div className="skeleton-row"><div className="skeleton skeleton-line" /></div><div className="skeleton-card" /></div>;
  if (!device) return <div className="empty-state"><h2>Phone unavailable</h2><p>{error || "This device could not be found."}</p><Link className="button button-secondary" href="/">Back to dashboard</Link></div>;

  return (
    <div>
      {toast && <div className="toast-stack" role="status" aria-live="polite"><div className={`toast ${toast.tone}`}><span className="toast-message">{toast.message}</span><button className="toast-close" aria-label="Dismiss notification" onClick={() => setToast(null)}>×</button></div></div>}
      {error && <div className="toast-stack" role="alert"><div className="toast error"><span className="toast-message">{error}</span></div></div>}
      <header className="detail-heading">
        <div><Link href="/" className="back-link">← All devices</Link><div className="eyebrow">Device details</div><h1>{device.name}</h1><span className={`status-badge ${device.status}`}>{device.status}</span></div>
        <div className="detail-controls">
          <button className="button" disabled={pending !== "" || device.status === "running" || device.status === "starting" || device.status === "stopping"} onClick={() => void action(device, "start")}>{pending === "start" ? "Starting…" : "Start"}</button>
          <button className="button button-secondary" disabled={pending !== "" || device.status === "stopped" || device.status === "stopping"} onClick={() => void action(device, "stop")}>{pending === "stop" ? "Stopping…" : "Stop"}</button>
          <button className="button button-secondary" disabled={pending !== ""} onClick={() => void action(device, "restart")}>{pending === "restart" ? "Restarting…" : "Restart"}</button>
        </div>
      </header>
      <section className="surface-card form-card">
        <div className="device-metadata">
          <Metadata label="Device ID" value={device.id} />
          <Metadata label="Profile" value={device.profile_id} />
          <Metadata label="System image" value={device.system_image} />
          <Metadata label="Assigned memory" value={`${device.ram_mb} MB`} />
          <Metadata label="Storage" value={`${device.storage_gb} GB`} />
          <Metadata label="Last activity" value={device.last_started_at ? new Date(device.last_started_at).toLocaleString() : "Never started"} />
        </div>
      </section>
      <div className="section-heading"><h2>Phone screen</h2><span className="device-subtitle">In-browser phone view · low-rate screenshots, not video</span></div>
      <LiveView deviceId={device.id} status={device.status} onStart={() => void action(device, "start")} />
      <DeviceCapabilities deviceId={device.id} running={device.status === "running"} />
      <details className="details-panel">
        <summary>Recent activity and logs ({logs.length})</summary>
        {logs.length === 0 ? <p className="log-list">No audit events recorded yet.</p> : <div className="log-list">{[...logs].reverse().slice(0, 30).map((log) => <div className="log-row" key={log.id}><span>{new Date(log.created_at).toLocaleString()} · {log.action}: {log.result}</span><span>{device.name}</span></div>)}</div>}
      </details>
    </div>
  );
}

function Metadata({ label, value }: { label: string; value: string }) {
  return <div className="metadata-item"><span className="metadata-label">{label}</span><span className="metadata-value">{value}</span></div>;
}
