"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";

export function AccountControls() {
  const router = useRouter();
  const { data: session } = authClient.useSession();
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState("");

  if (!session) return null;

  async function signOut() {
    setSigningOut(true);
    setError("");

    try {
      const result = await authClient.signOut();
      if (result.error) {
        setError(result.error.message || "Could not sign out.");
        return;
      }

      router.replace("/login");
    } catch (signOutError) {
      setError(
        signOutError instanceof Error
          ? signOutError.message
          : "Could not sign out."
      );
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <div className="inline-flex max-w-64 items-center gap-2 max-sm:max-w-none">
      {error && <span className="max-w-36 text-xs text-red-700" role="alert">{error}</span>}
      <span className="max-w-40 overflow-hidden text-ellipsis whitespace-nowrap text-xs text-emerald-900/70 max-sm:hidden" title={session.user.email}>
        {session.user.email}
      </span>
      <button className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 disabled:cursor-progress disabled:opacity-60 cursor-pointer" type="button" onClick={() => void signOut()} disabled={signingOut}>
        {signingOut ? "Signing out…" : "Sign out"}
      </button>
    </div>
  );
}
