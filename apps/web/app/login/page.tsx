"use client";

import { FormEvent, Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { api } from "../../lib/api";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitting(true);
    setError("");
    try {
      await api("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      const next = searchParams.get("next");
      router.replace(next?.startsWith("/") && !next.startsWith("//") ? next : "/");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Sign-in failed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="login-page">
      <section className="surface-card login-card">
        <div className="eyebrow">Private workspace</div>
        <h1>Sign in</h1>
        <p>Use the owner account configured for this deployment. Public account creation is disabled.</p>
        <form className="login-form" onSubmit={(event) => void submit(event)}>
          <label className="field">
            <span>Email</span>
            <input
              type="email"
              autoComplete="username"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </label>
          <label className="field">
            <span>Owner password</span>
            <input
              type="password"
              autoComplete="current-password"
              minLength={32}
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
            <span className="field-hint">The deployment requires a password with at least 32 characters.</span>
          </label>
          {error && <p className="login-error" role="alert">{error}</p>}
          <button className="button" type="submit" disabled={submitting}>
            {submitting ? "Signing in…" : "Sign in"}
          </button>
        </form>
      </section>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="login-page" aria-busy="true" />}>
      <LoginForm />
    </Suspense>
  );
}
