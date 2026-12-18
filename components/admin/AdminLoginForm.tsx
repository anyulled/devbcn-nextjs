"use client";

import React, { useState } from "react";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";

import { createClient } from "@/lib/supabase/client";

function resolveSafeAdminNextPath(nextPath: string | null): string {
  if (!nextPath || !nextPath.startsWith("/") || nextPath.startsWith("//") || nextPath.startsWith("/\\")) {
    return "/admin";
  }

  if (nextPath === "/admin" || nextPath.startsWith("/admin/") || nextPath.startsWith("/admin?")) {
    return nextPath;
  }

  return "/admin";
}

export function AdminLoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [oauthLoading, setOauthLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  const searchParams = useSearchParams();

  const safeNext = resolveSafeAdminNextPath(searchParams.get("next"));
  const urlError = searchParams.get("error") === "unauthorized" ? "This account is not authorized to access the DevBcn admin portal." : null;
  const displayedError = error ?? urlError;

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const supabase = createClient();

    const { error: signInError } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (signInError) {
      setError(signInError.message);
      setLoading(false);
      return;
    }

    router.replace(safeNext);
    router.refresh();
  };

  const handleGoogleLogin = async () => {
    setOauthLoading(true);
    setError(null);
    const supabase = createClient();
    const callbackUrl = `${globalThis.location.origin}/auth/callback?next=${encodeURIComponent(safeNext)}`;

    const { error: oauthError } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: callbackUrl,
      },
    });

    if (oauthError) {
      setError(oauthError.message);
      setOauthLoading(false);
    }
  };

  return (
    <div className="admin-login-container">
      <div className="admin-login-shell">
        <section className="admin-login-showcase">
          <span className="portal-kicker">DevBcn Control Layer</span>
          <h1>Admin access for sponsorship, job offers, and edition ops.</h1>
          <p>Use the internal portal to manage sponsor records and moderate the sponsor-facing workspace without the public site chrome getting in the way.</p>

          <div className="portal-metrics" aria-hidden="true">
            <div className="portal-metric">
              <strong>Internal</strong>
              <span>Backoffice only</span>
            </div>
            <div className="portal-metric">
              <strong>Secure</strong>
              <span>Role-gated access</span>
            </div>
            <div className="portal-metric">
              <strong>Focused</strong>
              <span>No public footer or distractions</span>
            </div>
          </div>
        </section>

        <div className="admin-login-card admin-login-card--admin">
          <div className="admin-login-header">
            <span className="portal-badge">Admin portal</span>
            <Image src="/assets/img/logo/logo.png" alt="DevBcn Logo" className="login-logo" width={160} height={54} />
            <h2>Sign in</h2>
            <p>Access sponsor management, categories, social planner, and global job offers.</p>
          </div>

          <div className="admin-login-form">
            {displayedError && (
              <div className="error-message" role="alert">
                {displayedError}
              </div>
            )}

            <button type="button" onClick={handleGoogleLogin} disabled={loading || oauthLoading} className="google-login-button">
              <i className="fab fa-google" aria-hidden="true"></i>
              <span>{oauthLoading ? "Redirecting to Google..." : "Sign in with Google"}</span>
            </button>

            <div className="oauth-divider" aria-hidden="true">
              <span>or use email</span>
            </div>

            <form onSubmit={handleLogin}>
              <div className="form-group">
                <label htmlFor="email">Email Address</label>
                <input id="email" type="email" placeholder="admin@devbcn.com" value={email} onChange={(e) => setEmail(e.target.value)} required />
              </div>

              <div className="form-group">
                <label htmlFor="password">Password</label>
                <input id="password" type="password" placeholder="••••••••" value={password} onChange={(e) => setPassword(e.target.value)} required />
              </div>

              <button type="submit" disabled={loading || oauthLoading} className="login-button">
                {loading ? "Signing in..." : "Enter admin"}
              </button>
            </form>
          </div>

          <div className="admin-login-footer">
            <p>&copy; {new Date().getFullYear()} Barcelona Developers Conference</p>
          </div>
        </div>
      </div>
    </div>
  );
}
