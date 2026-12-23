"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { api } from "../../lib/api";
import {
  waitForHostReadiness,
  type HostReadiness,
} from "../../lib/worker-readiness";

interface Choice { id: string; name: string; installed?: boolean }

export default function CreatePhone() {
  const [profiles, setProfiles] = useState<Choice[]>([]);
  const [images, setImages] = useState<Choice[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingError, setLoadingError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [toast, setToast] = useState<{ message: string; tone: "success" | "error" | "info" } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [progress, setProgress] = useState("");
  const [loadAttempt, setLoadAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    setLoading(true);
    setLoadingError("");
    void (async () => {
      try {
        await waitForHostReadiness(
          () => api<HostReadiness>("/api/host"),
          "worker",
          (message) => { if (active) setProgress(message); },
          { signal: controller.signal },
        );
        if (!active) return;
        const [profileResult, imageResult] = await Promise.all([
          api<{ profiles: Choice[] }>("/api/profiles"),
          api<{ systemImages: Choice[] }>("/api/system-images"),
        ]);
        if (!active) return;
        setProfiles(profileResult.profiles);
        setImages(imageResult.systemImages.filter((image) => image.installed));
        setProgress("");
      } catch (caught) {
        if (active) {
          setLoadingError(caught instanceof Error ? caught.message : "Could not load create options.");
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
      controller.abort();
    };
  }, [loadAttempt]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFieldErrors({});
    setToast(null);
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const input = {
      name: String(form.get("name") ?? ""),
      profileId: String(form.get("profile") ?? ""),
      systemImage: String(form.get("image") ?? ""),
      ramMb: Number(form.get("ram")) || undefined,
      notes: String(form.get("notes") ?? "") || undefined,
    };
    const errors: Record<string, string> = {};
    if (input.name.trim().length === 0) errors.name = "Enter a device name.";
    else if (input.name.trim().length > 64) errors.name = "Use 64 characters or fewer.";
    if (!profiles.some((profile) => profile.id === input.profileId)) errors.profileId = "Choose an available profile.";
    if (!images.some((image) => image.id === input.systemImage)) errors.systemImage = "Choose an installed system image.";
    if (input.notes && input.notes.length > 500) errors.notes = "Use 500 characters or fewer.";
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setToast({ message: "Check the highlighted fields and try again.", tone: "error" });
      return;
    }

    setSubmitting(true);
    try {
      setProgress("");
      await waitForHostReadiness(
        () => api<HostReadiness>("/api/host"),
        "create",
        setProgress,
      );
      setProgress("Resources ready. Creating your phone…");
      await api("/api/devices", { method: "POST", body: JSON.stringify(input) });
      setToast({ message: "Your phone was created.", tone: "success" });
      formElement.reset();
    } catch (caught) {
      setToast({ message: caught instanceof Error ? caught.message : "Could not create phone.", tone: "error" });
    } finally {
      setSubmitting(false);
      setProgress("");
    }
  };

  return (
    <div>
      {toast && <div className="toast-stack" role="status" aria-live="polite"><div className={`toast ${toast.tone}`}><span className="toast-message">{toast.message}</span><button className="toast-close" aria-label="Dismiss notification" onClick={() => setToast(null)}>×</button></div></div>}
      <header className="page-heading">
        <div><div className="eyebrow">Device setup</div><h1>Create a phone</h1><p>Choose an installed Android image and profile. Your connected worker provisions the virtual device.</p></div>
        <Link className="button button-secondary" href="/">Back to dashboard</Link>
      </header>
      {loading ? <div className="form-layout" aria-label="Loading phone setup options" aria-busy="true"><div className="skeleton-card"><div className="skeleton skeleton-line" /><div className="skeleton skeleton-line" />{progress && <p role="status">{progress}</p>}</div><div className="skeleton-card" /></div>
        : loadingError ? <div className="empty-state"><h2>Setup options unavailable</h2><p>{loadingError}</p><button className="button button-secondary" type="button" onClick={() => setLoadAttempt((attempt) => attempt + 1)}>Retry</button><Link className="button button-secondary" href="/">Return to dashboard</Link></div>
          : <form className="form-layout" onSubmit={submit} noValidate>
            <section className="form-card">
              <h2>Phone details</h2>
              <p>Only installed Android system images are available.</p>
              <div className="form-grid">
                <div className="field field-wide">
                  <label htmlFor="phone-name">Device name</label>
                  <input id="phone-name" name="name" autoComplete="off" maxLength={64} required aria-describedby={fieldErrors.name ? "name-error" : "name-hint"} />
                  <span id={fieldErrors.name ? "name-error" : "name-hint"} className={fieldErrors.name ? "field-error" : "field-hint"}>{fieldErrors.name ?? "Use a short name you will recognize in your dashboard."}</span>
                </div>
                <div className="field">
                  <label htmlFor="phone-profile">Device profile</label>
                  <select id="phone-profile" name="profile" defaultValue={profiles[0]?.id ?? ""} required aria-describedby={fieldErrors.profileId ? "profile-error" : undefined}>
                    {profiles.map((profile) => <option key={profile.id} value={profile.id}>{profile.name}</option>)}
                  </select>
                  {fieldErrors.profileId && <span id="profile-error" className="field-error">{fieldErrors.profileId}</span>}
                </div>
                <div className="field">
                  <label htmlFor="phone-image">System image</label>
                  <select id="phone-image" name="image" defaultValue={images[0]?.id ?? ""} required aria-describedby={fieldErrors.systemImage ? "image-error" : undefined}>
                    {images.map((image) => <option key={image.id} value={image.id}>{image.name}</option>)}
                  </select>
                  {fieldErrors.systemImage && <span id="image-error" className="field-error">{fieldErrors.systemImage}</span>}
                </div>
                <div className="field">
                  <label htmlFor="phone-ram">Memory preset</label>
                  <select id="phone-ram" name="ram" defaultValue="1024">
                    <option value="1024">1 GB · Recommended</option>
                    <option value="2048">2 GB</option>
                    <option value="3072">3 GB</option>
                  </select>
                  <span className="field-hint">Higher memory uses more host RAM.</span>
                </div>
                <div className="field field-wide">
                  <label htmlFor="phone-notes">Notes <span className="field-hint">(optional)</span></label>
                  <textarea id="phone-notes" name="notes" maxLength={500} placeholder="What will you use this test device for?" aria-describedby={fieldErrors.notes ? "notes-error" : undefined} />
                  {fieldErrors.notes && <span id="notes-error" className="field-error">{fieldErrors.notes}</span>}
                </div>
              </div>
              {progress && <p className="field-hint" role="status" aria-live="polite">{progress}</p>}
              <div className="form-actions"><button className="button" type="submit" disabled={submitting}>{submitting ? (progress ? "Waiting…" : "Creating…") : "Create phone"}</button></div>
            </section>
            <aside className="form-aside">
              <h2>Before you create</h2>
              <p>Provisioning needs free disk space for the virtual device. Existing installed system images are reused.</p>
              <p>Start operations are gated by host capacity (2 GB available RAM and 3 GB free disk by default).</p>
              <p>Android only. iOS devices and phone numbers are not supported.</p>
            </aside>
          </form>}
    </div>
  );
}
