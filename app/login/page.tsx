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
    <main className="min-h-screen bg-gradient-to-br from-stone-50 via-emerald-50 to-stone-50 px-4 pb-10 sm:px-6">
      <header className="mx-auto flex h-16 max-w-7xl items-center justify-between sm:h-20">
        <Brand />
        <InstallAppButton />
      </header>

      <section className="mx-auto mt-8 w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-xl sm:mt-16 sm:p-8" aria-labelledby="auth-title">
        <div className="text-xs font-bold tracking-widest text-emerald-800">{creatingAccount ? "YOUR OWN SPACE" : "WELCOME BACK"}</div>
        <h1 id="auth-title" className="mb-2 mt-3 text-3xl font-bold tracking-tight text-slate-800">{creatingAccount ? "Create your account" : "Sign in"}</h1>
        <p className="text-sm leading-relaxed text-slate-500">
          {creatingAccount
            ? "Your device, destinations, and settings stay private to you."
            : "Sign in to get back to your saved places and device."}
        </p>

        <form className="mt-6" onSubmit={submit}>
          {creatingAccount && (
            <>
              <label className="mb-2 mt-4 block text-xs font-bold tracking-widest text-slate-500" htmlFor="account-name">YOUR NAME</label>
              <input
                id="account-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="How should we address you?"
                autoComplete="name"
                maxLength={80}
                required
                className="h-11 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-700 outline-none placeholder:text-slate-400 focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100"
              />
            </>
          )}

          <label className="mb-2 mt-4 block text-xs font-bold tracking-widest text-slate-500" htmlFor="account-email">EMAIL ADDRESS</label>
          <input
            id="account-email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
            autoComplete="email"
            maxLength={254}
            required
            className="h-11 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-700 outline-none placeholder:text-slate-400 focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100"
          />

          <label className="mb-2 mt-4 block text-xs font-bold tracking-widest text-slate-500" htmlFor="account-password">PASSWORD</label>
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
            className="h-11 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-700 outline-none placeholder:text-slate-400 focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100"
          />

          {error && <div className="mt-3 rounded-lg bg-red-50 px-3 py-2.5 text-xs leading-relaxed text-red-800" role="alert">{error}</div>}

          <button className="mt-6 flex h-11 w-full items-center justify-between rounded-xl bg-emerald-800 px-4 text-sm font-bold text-white disabled:cursor-progress disabled:opacity-60" type="submit" disabled={submitting || isPending}>
            {submitting
              ? creatingAccount ? "Creating account…" : "Signing in…"
              : creatingAccount ? "Create account" : "Sign in"}
            {!submitting && <span className="text-lg" aria-hidden="true">→</span>}
          </button>
        </form>

        <div className="mt-5 flex justify-center gap-1 text-xs text-slate-500">
          {creatingAccount ? "Already have an account?" : "New to Nav Sender?"}
          <button
            className="font-bold text-emerald-800"
            type="button"
            onClick={() => {
              setCreatingAccount((current) => !current);
              setError("");
            }}
          >
            {creatingAccount ? "Sign in" : "Create account"}
          </button>
        </div>
        <div className="mt-6 border-t border-slate-100 pt-4 text-center text-xs leading-relaxed text-slate-400">
          Your settings and saved places are only accessible from your account.
        </div>
      </section>
    </main>
  );
}
