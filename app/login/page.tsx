"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Brand } from "@/components/brand";
import { InstallAppButton } from "@/components/install-app";
import { authClient } from "@/lib/auth-client";

export default function LoginPage() {
  const router = useRouter();
  const { data: session, isPending } = authClient.useSession();
  const [creatingAccount, setCreatingAccount] = useState(true);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (session) router.replace("/");
  }, [router, session]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (submitting) return;

    setSubmitting(true);
    setError("");
    try {
      const result = creatingAccount
        ? await authClient.signUp.email({
            name: name.trim(),
            email: email.trim(),
            password,
          })
        : await authClient.signIn.email({
            email: email.trim(),
            password,
          });

      if (result.error) {
        setError(result.error.message || "Could not authenticate your account.");
        return;
      }

      router.replace("/");
    } catch (authError) {
      setError(
        authError instanceof Error
          ? authError.message
          : "Could not authenticate your account."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="auth-page">
      <header className="auth-topbar">
        <Brand />
        <InstallAppButton />
      </header>

      <section className="auth-card" aria-labelledby="auth-title">
        <div className="eyebrow">{creatingAccount ? "YOUR OWN SPACE" : "WELCOME BACK"}</div>
        <h1 id="auth-title">{creatingAccount ? "Create your account" : "Sign in"}</h1>
        <p className="auth-description">
          {creatingAccount
            ? "Your device, destinations, and settings stay private to you."
            : "Sign in to get back to your saved places and device."}
        </p>

        <form className="auth-form" onSubmit={submit}>
          {creatingAccount && (
            <>
              <label className="field-label" htmlFor="account-name">YOUR NAME</label>
              <input
                id="account-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="How should we address you?"
                autoComplete="name"
                maxLength={80}
                required
              />
            </>
          )}

          <label className="field-label" htmlFor="account-email">EMAIL ADDRESS</label>
          <input
            id="account-email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
            autoComplete="email"
            maxLength={254}
            required
          />

          <label className="field-label" htmlFor="account-password">PASSWORD</label>
          <input
            id="account-password"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder={creatingAccount ? "At least 12 characters" : "Your password"}
            autoComplete={creatingAccount ? "new-password" : "current-password"}
            minLength={creatingAccount ? 12 : 1}
            maxLength={128}
            required
          />

          {error && <div className="auth-error" role="alert">{error}</div>}

          <button className="auth-submit" type="submit" disabled={submitting || isPending}>
            {submitting
              ? creatingAccount ? "Creating account…" : "Signing in…"
              : creatingAccount ? "Create account" : "Sign in"}
            {!submitting && <span aria-hidden="true">→</span>}
          </button>
        </form>

        <div className="auth-switch">
          {creatingAccount ? "Already have an account?" : "New to Nav Sender?"}
          <button
            type="button"
            onClick={() => {
              setCreatingAccount((current) => !current);
              setError("");
            }}
          >
            {creatingAccount ? "Sign in" : "Create account"}
          </button>
        </div>
        <div className="auth-privacy">
          Your settings and saved places are only accessible from your account.
        </div>
      </section>
    </main>
  );
}
