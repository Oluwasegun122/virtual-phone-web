export interface HostReadiness {
  disk: { freeMb: number };
  thresholds: { freeRamMb: number; freeDiskMb: number; maxConcurrentDevices: number };
  startAllowed: boolean;
  reason: string | null;
  worker?: { online: boolean };
}

export type ReadinessMode = "worker" | "create" | "start";

export function readinessMessage(host: HostReadiness, mode: ReadinessMode): string | null {
  if (host.worker && !host.worker.online) {
    return "Waiting for your PC's Android worker to connect…";
  }
  if (mode === "start" && !host.startAllowed) {
    return `Waiting for host capacity: ${host.reason ?? "start gate is not ready."}`;
  }
  if (mode === "create" && host.disk.freeMb < host.thresholds.freeDiskMb) {
    return `Waiting for free disk space: ${host.disk.freeMb} MB available; ${host.thresholds.freeDiskMb} MB required.`;
  }
  return null;
}

export async function waitForHostReadiness(
  getHost: () => Promise<HostReadiness>,
  mode: ReadinessMode,
  onWaiting: (message: string) => void = () => undefined,
  options: { intervalMs?: number; timeoutMs?: number; signal?: AbortSignal } = {},
): Promise<void> {
  const intervalMs = options.intervalMs ?? 3_000;
  const timeoutMs = options.timeoutMs ?? 5 * 60_000;
  const deadline = Date.now() + timeoutMs;

  while (true) {
    if (options.signal?.aborted) throw new Error("Readiness wait was cancelled.");
    const host = await getHost();
    if (options.signal?.aborted) throw new Error("Readiness wait was cancelled.");
    const message = readinessMessage(host, mode);
    if (!message) return;

    onWaiting(message);
    const remainingMs = deadline - Date.now();
    if (remainingMs <= 0) {
      const minutes = Math.max(1, Math.ceil(timeoutMs / 60_000));
      throw new Error(`${message} Still unavailable after ${minutes} minute${minutes === 1 ? "" : "s"}.`);
    }
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        options.signal?.removeEventListener("abort", cancel);
        resolve();
      }, Math.min(intervalMs, remainingMs));
      const cancel = () => {
        clearTimeout(timer);
        reject(new Error("Readiness wait was cancelled."));
      };
      options.signal?.addEventListener("abort", cancel, { once: true });
    });
  }
}
