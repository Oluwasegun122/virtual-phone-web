"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "../lib/api";

interface HostInfo {
  ram: { availableMb: number };
  disk: { freeMb: number };
  thresholds: { freeRamMb: number; freeDiskMb: number };
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<"light" | "dark" | null>(null);
  const [host, setHost] = useState<HostInfo | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState("");

  useEffect(() => {
    setTheme(window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  }, []);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const next = await api<HostInfo>("/api/host");
        if (active) setHost(next);
      } catch {
        if (active) setHost(null);
      }
    };
    void load();
    const timer = setInterval(() => void load(), 15_000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  const hostStatus = !host
    ? { tone: "unknown", label: "Host unavailable" }
    : host.ram.availableMb < host.thresholds.freeRamMb || host.disk.freeMb < host.thresholds.freeDiskMb
      ? { tone: "danger", label: "Capacity below start gate" }
      : host.ram.availableMb < host.thresholds.freeRamMb + 512 || host.disk.freeMb < host.thresholds.freeDiskMb + 1024
        ? { tone: "warning", label: "Host capacity is low" }
        : { tone: "healthy", label: "Host capacity healthy" };

  return (
    <div className={`app-shell${theme ? ` theme-${theme}` : ""}`}>
      <aside className="sidebar">
        <Link className="brand" href="/">
          <span className="brand-mark" aria-hidden="true">V</span>
          <span>Virtual Phone</span>
        </Link>
        <nav className="sidebar-nav" aria-label="Main navigation">
          <Link href="/" className="nav-link"><span aria-hidden="true">▦</span> Dashboard</Link>
          <Link href="/create" className="nav-link"><span aria-hidden="true">＋</span> Create phone</Link>
          <Link href="/capabilities" className="nav-link"><span aria-hidden="true">◇</span> Capabilities</Link>
          <Link href="/camera" className="nav-link"><span aria-hidden="true">▣</span> Camera &amp; QR</Link>
          <Link href="/guide" className="nav-link"><span aria-hidden="true">ⓘ</span> Connection guide</Link>
        </nav>
        <div className="sidebar-footer">Cross-device workspace</div>
      </aside>
      <div className="app-content">
        <header className="topbar">
          <div className="host-summary" title="Host capacity compared with new-start thresholds">
            <span className={`capacity-indicator ${hostStatus.tone}`} aria-hidden="true" />
            <span className="host-status-label">{hostStatus.label}</span>
            <span className="host-metric">{host ? `${host.ram.availableMb} MB RAM` : "— MB RAM"}</span>
            <span className="host-separator" aria-hidden="true">·</span>
            <span className="host-metric">{host ? `${(host.disk.freeMb / 1024).toFixed(1)} GB disk` : "— GB disk"}</span>
          </div>
          <button
            type="button"
            className="button button-quiet theme-toggle"
            aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
            aria-pressed={theme === "dark"}
            onClick={() => {
              const isDark = theme
                ? theme === "dark"
                : window.matchMedia("(prefers-color-scheme: dark)").matches;
              setTheme(isDark ? "light" : "dark");
            }}
          >
            <span aria-hidden="true">{theme === "dark" ? "☼" : "◐"}</span>
            <span className="theme-toggle-label">{theme === "dark" ? "Light" : "Dark"} mode</span>
          </button>
          {process.env.NEXT_PUBLIC_PUBLIC_DEPLOYMENT_AUTH === "true" && (
            <button
              type="button"
              className="button button-quiet theme-toggle"
              disabled={signingOut}
              onClick={async () => {
                setSigningOut(true);
                try {
                  await api("/api/auth/logout", { method: "POST", body: "{}" });
                  window.location.assign("/login");
                } catch (error) {
                  setSignOutError(error instanceof Error ? error.message : "Could not sign out.");
                  setSigningOut(false);
                }
              }}
            >
              {signingOut ? "Signing out…" : "Sign out"}
            </button>
          )}
          {signOutError && <span role="alert" className="login-error">{signOutError}</span>}
        </header>
        <main className="page-content">{children}</main>
      </div>
    </div>
  );
}
