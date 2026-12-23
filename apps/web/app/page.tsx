"use client";

import { useEffect, useState } from "react";
import { api, type Device } from "../lib/api";
import { DeviceCard } from "../components/DeviceCard";
import {
  waitForHostReadiness,
  type HostReadiness,
} from "../lib/worker-readiness";

interface HostInfo extends HostReadiness {
  ram: { availableMb: number; freeMb: number; totalMb: number };
}

export default function Dashboard() {
  const [devices, setDevices] = useState<Device[]>([]);
  const [host, setHost] = useState<HostInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ message: string; tone: "success" | "error" | "info" } | null>(null);
  const [apiUnavailable, setApiUnavailable] = useState(false);
  const [workerOffline, setWorkerOffline] = useState(false);
  const load = async () => {
    try {
      const [deviceResult, hostResult] = await Promise.all([
        api<{ devices: Device[] }>("/api/devices"),
        api<HostInfo>("/api/host"),
      ]);
      setDevices(deviceResult.devices);
      setHost(hostResult);
      setWorkerOffline(hostResult.worker?.online === false);
      setApiUnavailable(false);
    } catch (caught) {
      const detail = caught instanceof Error ? caught.message : "Connection failed.";
      if (!apiUnavailable) setToast({ message: `API unavailable: ${detail}`, tone: "error" });
      setApiUnavailable(true);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { void load(); }, []);
  useEffect(() => {
    const transitioning = devices.some((device) => device.status === "starting" || device.status === "stopping");
    if (!apiUnavailable && !transitioning && !workerOffline) return;
    const timer = setInterval(() => void load(), apiUnavailable ? 10_000 : 3_000);
    return () => clearInterval(timer);
  }, [apiUnavailable, devices, workerOffline]);

  const action = async (
    device: Device,
    kind: "start" | "stop" | "restart" | "delete",
    onProgress: (message: string) => void,
  ) => {
    if (kind === "delete" && !window.confirm(`Delete ${device.name}?`)) return;
    try {
      if (kind === "start" || kind === "restart") {
        await waitForHostReadiness(
          () => api<HostInfo>("/api/host"),
          "start",
          (message) => {
            onProgress("Waiting…");
            setToast({ message, tone: "info" });
          },
        );
      }
      if (kind === "delete") await api(`/api/devices/${device.id}`, { method: "DELETE" });
      else await api(`/api/devices/${device.id}/${kind}`, { method: "POST", body: "{}" });
      setToast({ message: `${device.name}: ${kind} request accepted.`, tone: "success" });
      await load();
    } catch (caught) {
      setToast({ message: caught instanceof Error ? caught.message : `Could not ${kind} device.`, tone: "error" });
    }
  };

  const totals = {
    total: devices.length,
    running: devices.filter((device) => device.status === "running").length,
    stopped: devices.filter((device) => device.status === "stopped").length,
    error: devices.filter((device) => device.status === "error").length,
  };
  const canStartDevice = devices.length === 0 || devices.some((device) => device.status === "stopped");
  const startGateMessage = !host
    ? null
    : host.startAllowed
      ? "New starts are allowed."
      : canStartDevice
        ? host.reason
        : "This gate applies only to new starts; existing running devices are unaffected.";
  return (
    <div>
      {toast && <div className="toast-stack" role="status" aria-live="polite"><div className={`toast ${toast.tone}`}><span className="toast-message">{toast.message}{apiUnavailable && " Retrying in 10 seconds."}</span><button className="toast-close" aria-label="Dismiss notification" onClick={() => setToast(null)}>×</button></div></div>}
      <header className="page-heading">
        <div><div className="eyebrow">Workspace</div><h1>Your devices</h1><p>Manage Android phones on your connected worker and check its capacity at a glance.</p></div>
        <a className="button" href="/create"><span aria-hidden="true">＋</span> Create phone</a>
      </header>
      <section className="stat-grid" aria-label="Device totals">
        <StatCard label="Total phones" value={totals.total} icon="devices" />
        <StatCard label="Running" value={totals.running} icon="running" tone="green" />
        <StatCard label="Stopped" value={totals.stopped} icon="stopped" tone="amber" />
        <StatCard label="Needs attention" value={totals.error} icon="error" tone="red" />
      </section>
      {host && <section className="surface-card host-card" aria-label="Host capacity">
        <div className="host-card-header"><span className="host-card-title">Host capacity</span><span className={`status-badge ${host.worker?.online === false ? "error" : host.startAllowed ? "running" : "starting"}`}>{host.worker?.online === false ? "PC worker offline" : host.startAllowed ? "Ready for new starts" : "Capacity constrained"}</span></div>
        <div className="host-card-metrics">
          <span>{host.ram.availableMb} MB available RAM</span>
          <span>{host.ram.freeMb} MB free RAM</span>
          <span>{(host.disk.freeMb / 1024).toFixed(1)} GB free disk</span>
        </div>
        <div className={`gate-copy${!host.startAllowed && canStartDevice ? " blocked" : ""}`}>
          <strong>Start gate (applies to new starts):</strong> RAM {host.thresholds.freeRamMb} MB · disk {host.thresholds.freeDiskMb} MB · max {host.thresholds.maxConcurrentDevices} device
          <div>{host.worker?.online === false ? "The worker must be running on your PC. Configure it to start automatically when you sign in; then create and start phones from this page." : startGateMessage}</div>
        </div>
      </section>}
      <section aria-labelledby="devices-heading">
        <div className="section-heading"><h2 id="devices-heading">All devices</h2>{!loading && <span className="device-subtitle">{devices.length} {devices.length === 1 ? "phone" : "phones"}</span>}</div>
        {loading ? <div className="device-list" aria-label="Loading devices"><div className="skeleton-row"><div className="skeleton skeleton-line" /></div><div className="skeleton-row"><div className="skeleton skeleton-line" /></div></div>
          : devices.length === 0
            ? <div className="empty-state"><div className="empty-illustration" aria-hidden="true">▯</div><h2>No phones yet</h2><p>Create a virtual Android phone to get started. Phones run on your connected worker.</p><a className="button" href="/create">Create your first phone</a></div>
            : <div className="device-list">{devices.map((device) => <DeviceCard key={device.id} device={device} onAction={action} />)}</div>}
      </section>
    </div>
  );
}

function StatCard({ label, value, icon, tone = "blue" }: { label: string; value: number; icon: "devices" | "running" | "stopped" | "error"; tone?: "blue" | "green" | "amber" | "red" }) {
  const drawings = {
    devices: <><rect x="6" y="3" width="12" height="18" rx="2" /><path d="M10 18h4" /></>,
    running: <><circle cx="12" cy="12" r="9" /><path d="m9 8 7 4-7 4V8Z" /></>,
    stopped: <><circle cx="12" cy="12" r="9" /><path d="M9 9h6v6H9z" /></>,
    error: <><path d="M12 3 2.8 20h18.4L12 3Z" /><path d="M12 9v4m0 3h.01" /></>,
  };
  return <article className="stat-card"><span className={`stat-icon ${tone}`}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{drawings[icon]}</svg></span><span><span className="stat-label">{label}</span><strong className="stat-value">{value}</strong></span></article>;
}
