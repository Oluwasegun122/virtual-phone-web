"use client";

import Link from "next/link";
import { useState } from "react";
import type { Device } from "../lib/api";

function ActionIcon({ name }: { name: "start" | "stop" | "restart" | "delete" }) {
  const paths = {
    start: <path d="m8 5 11 7-11 7V5Z" />,
    stop: <path d="M7 7h10v10H7z" />,
    restart: <path d="M20 7v5h-5M4 17v-5h5m8-3a6 6 0 0 0-10-2L4 12m16 0-3 5a6 6 0 0 1-10 0" />,
    delete: <><path d="M4 7h16M10 11v6m4-6v6M6 7l1 13h10l1-13M9 7V4h6v3" /></>,
  };
  return <svg className="button-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}

export function DeviceCard({
  device,
  onAction,
}: {
  device: Device;
  onAction: (
    device: Device,
    action: "start" | "stop" | "restart" | "delete",
    onProgress: (message: string) => void,
  ) => Promise<void> | void;
}) {
  const [pending, setPending] = useState("");
  const [pendingMessage, setPendingMessage] = useState("");
  const protectedDevice = device.avd_name === "vphone-pixel2-api35";
  const run = async (action: "start" | "stop" | "restart" | "delete") => {
    setPending(action);
    setPendingMessage("");
    try {
      await onAction(device, action, setPendingMessage);
    } finally {
      setPending("");
      setPendingMessage("");
    }
  };
  const active = device.status === "running" || device.status === "starting" || device.status === "stopping";
  const activity = device.last_started_at
    ? new Date(device.last_started_at).toLocaleString()
    : "Never started";
  return (
    <article className="device-card">
      <div>
        <Link className="device-name" href={`/devices/${device.id}`}>{device.name}</Link>
        <div className="device-subtitle">{device.profile_id} · {device.ram_mb} MB RAM</div>
      </div>
      <div><span className={`status-badge ${device.status}`}>{device.status}</span></div>
      <div className="device-last-activity">Last activity · {activity}</div>
      <div className="device-actions">
        <button className="button button-small" disabled={pending !== "" || active} onClick={() => void run("start")}><ActionIcon name="start" />{pending === "start" ? (pendingMessage || "Starting…") : "Start"}</button>
        <button className="button button-secondary button-small" disabled={pending !== "" || device.status === "stopped" || device.status === "stopping"} onClick={() => void run("stop")}><ActionIcon name="stop" />{pending === "stop" ? "Stopping…" : "Stop"}</button>
        <button className="button button-secondary button-small" disabled={pending !== ""} onClick={() => void run("restart")}><ActionIcon name="restart" />{pending === "restart" ? (pendingMessage || "Restarting…") : "Restart"}</button>
        <button className="button button-danger button-small" disabled={pending !== "" || protectedDevice} title={protectedDevice ? "Protected real AVD" : "Delete device"} onClick={() => void run("delete")}><ActionIcon name="delete" />{pending === "delete" ? "Deleting…" : "Delete"}</button>
      </div>
    </article>
  );
}
