"use client";

import { useEffect, useState, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { setStoredSession, setSuperAdminMasterSession } from "@/lib/auth";
import Link from "next/link";

function AuthCallbackContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextUrl = searchParams.get("next") || "/superadmin";

  const [status, setStatus] = useState<"processing" | "error" | "success">("processing");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;

    async function handleAuth() {
      try {
        // 1. Retrieve the active Supabase session (handles PKCE code or hash exchange in browser)
        const { data: { session }, error: sessionError } = await supabase.auth.getSession();

        if (sessionError) {
          throw sessionError;
        }

        if (!session?.access_token) {
          // Listen for onAuthStateChange in case session is still resolving
          const { data: authListener } = supabase.auth.onAuthStateChange(async (event, currentSession) => {
            if (currentSession?.access_token && isMounted) {
              authListener.subscription.unsubscribe();
              await verifyWithBackend(currentSession.access_token);
            }
          });

          // Timeout after 8 seconds if no session received
          setTimeout(() => {
            if (isMounted && status === "processing") {
              setStatus("error");
              setErrorMessage("Google authentication timed out. No active session received.");
            }
          }, 8000);
          return;
        }

        await verifyWithBackend(session.access_token);
      } catch (err: any) {
        if (isMounted) {
          setStatus("error");
          setErrorMessage(err.message || "Failed to complete Google authentication.");
        }
      }
    }

    async function verifyWithBackend(accessToken: string) {
      try {
        const res = await fetch("/api/auth/google-session", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ access_token: accessToken }),
        });

        const data = await res.json();

        if (!res.ok) {
          throw new Error(data.error || "Authentication verification rejected by server.");
        }

        if (isMounted) {
          // Sync client-side session state
          setSuperAdminMasterSession(true);
          setStoredSession({
            role: data.user.role,
            username: data.user.username,
            fullName: data.user.fullName,
            librarySlug: data.user.slug || "target-library",
            isMaster: true,
          });

          if (typeof window !== "undefined") {
            sessionStorage.setItem("target_lib_admin_override", "true");
            localStorage.setItem("target_lib_admin_override", "true");
          }

          setStatus("success");
          // Use full redirect to ensure cookies and layout rehydrate cleanly
          window.location.href = nextUrl;
        }
      } catch (err: any) {
        if (isMounted) {
          setStatus("error");
          setErrorMessage(err.message || "SuperAdmin authorization failed.");
        }
      }
    }

    handleAuth();

    return () => {
      isMounted = false;
    };
  }, [nextUrl]);

  return (
    <div className="min-h-screen bg-neutral-950 text-white flex flex-col items-center justify-center p-4">
      <div className="bg-neutral-900 border border-neutral-800 rounded-3xl p-8 max-w-md w-full shadow-2xl text-center space-y-6">
        {status === "processing" && (
          <>
            <div className="w-16 h-16 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-400 flex items-center justify-center mx-auto animate-pulse">
              <svg className="w-8 h-8 animate-spin" viewBox="0 0 24 24" fill="none">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
              </svg>
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-neutral-100">Verifying Founder Credentials</h1>
              <p className="text-xs text-neutral-400 mt-2">
                Securely confirming Google OAuth token with Supabase and verifying SuperAdmin authorization...
              </p>
            </div>
          </>
        )}

        {status === "success" && (
          <>
            <div className="w-16 h-16 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center text-3xl mx-auto">
              ✓
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-emerald-300">SuperAdmin Verified!</h1>
              <p className="text-xs text-neutral-400 mt-1">Redirecting to founder control console...</p>
            </div>
          </>
        )}

        {status === "error" && (
          <>
            <div className="w-16 h-16 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-400 flex items-center justify-center text-3xl mx-auto">
              ⚠️
            </div>
            <div className="space-y-2">
              <h1 className="text-xl font-bold tracking-tight text-rose-300">Access Denied</h1>
              <p className="text-xs text-neutral-300 bg-rose-950/40 border border-rose-900/50 p-3 rounded-xl leading-relaxed text-left">
                {errorMessage}
              </p>
            </div>
            <div className="pt-2">
              <Link
                href="/superadmin"
                className="inline-block w-full py-2.5 px-4 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-xs font-semibold transition"
              >
                Back to SuperAdmin Portal
              </Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default function AuthCallbackPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-neutral-950 flex items-center justify-center text-neutral-400 text-sm">
          Loading authentication gateway...
        </div>
      }
    >
      <AuthCallbackContent />
    </Suspense>
  );
}
