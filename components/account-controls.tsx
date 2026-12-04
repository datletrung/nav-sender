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
    <div className="account-controls">
      {error && <span className="account-error" role="alert">{error}</span>}
      <span className="account-email" title={session.user.email}>
        {session.user.email}
      </span>
      <button type="button" onClick={() => void signOut()} disabled={signingOut}>
        {signingOut ? "Signing out…" : "Sign out"}
      </button>
    </div>
  );
}
