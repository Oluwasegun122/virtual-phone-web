export const apiBase = process.env.NEXT_PUBLIC_API_URL ??
  (process.env.NODE_ENV === "production" ? "" : "http://127.0.0.1:3001");

export interface Device {
  id: string;
  name: string;
  avd_name: string;
  profile_id: string;
  system_image: string;
  status: "created" | "provisioning" | "stopped" | "starting" | "running" | "stopping" | "error";
  ram_mb: number;
  storage_gb: number;
  updated_at: string;
  last_started_at: string | null;
  owner_id: string;
}

export async function api<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`${apiBase}${path}`, {
    ...options,
    headers: { "Content-Type": "application/json", ...(options?.headers ?? {}) },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error((body as { error?: string }).error ?? `Request failed (${response.status})`);
  }
  return body as T;
}

export async function apiBlob(path: string, accept = "image/png"): Promise<{ blob: Blob; elapsedMs: number }> {
  const started = performance.now();
  const response = await fetch(`${apiBase}${path}`, {
    headers: { Accept: accept },
    cache: "no-store",
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error((body as { error?: string }).error ?? `Screen request failed (${response.status})`);
  }
  const blob = await response.blob();
  return { blob, elapsedMs: performance.now() - started };
}
