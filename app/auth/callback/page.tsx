"use client";

import { useEffect, useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { setStoredSession, setSuperAdminMasterSession } from "@/lib/auth";
import Link from "next/link";

function safeRelativeRedirect(raw?: string | null, fallback: string = "/"): string {
  if (!raw || typeof raw !== "string") return fallback;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.includes("\\")) {
    return fallback;
  }
  return trimmed;
}

interface StudentMemberOption {
  student_id: number;
  displayName: string;
  hasLinkedEmail: boolean;
}

function AuthCallbackContent() {
  const searchParams = useSearchParams();
  const nextUrl = searchParams.get("next");
  const targetSlug = searchParams.get("slug") || "";
  const authMode = searchParams.get("mode") || "";
  const isStudentMode = authMode === "student";

  const [status, setStatus] = useState<"processing" | "error" | "success" | "needs_link">("processing");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [userRole, setUserRole] = useState<string>(isStudentMode ? "student" : "superadmin");
  const [destinationUrl, setDestinationUrl] = useState<string>(isStudentMode ? "/student" : "/superadmin");
  const [pendingToken, setPendingToken] = useState<string | null>(null);
  const [googleEmail, setGoogleEmail] = useState<string>("");
  const [linkPhone, setLinkPhone] = useState<string>("");
  const [memberOptions, setMemberOptions] = useState<StudentMemberOption[]>([]);
  const [linking, setLinking] = useState<boolean>(false);
  const [linkError, setLinkError] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;
    let resolved = false;

    async function handleAuth() {
      try {
        // 0. Direct URL Hash Extraction for Instant Login
        if (typeof window !== "undefined" && window.location.hash.includes("access_token")) {
          const hashParams = new URLSearchParams(window.location.hash.substring(1));
          const directToken = hashParams.get("access_token");
          if (directToken) {
            await verifyWithBackend(directToken);
            return;
          }
        }

        // 1. Retrieve the active Supabase session (handles PKCE code or hash exchange in browser)
        const { data: { session }, error: sessionError } = await supabase.auth.getSession();

        if (sessionError) {
          throw sessionError;
        }

        if (!session?.access_token) {
          // Listen for onAuthStateChange in case session is still resolving
          const { data: authListener } = supabase.auth.onAuthStateChange(async (_event, currentSession) => {
            if (currentSession?.access_token && isMounted && !resolved) {
              authListener.subscription.unsubscribe();
              await verifyWithBackend(currentSession.access_token);
            }
          });

          // Timeout after 10 seconds if no session received
          setTimeout(() => {
            if (isMounted && !resolved) {
              setStatus("error");
              setErrorMessage("Google authentication timed out. No active session received.");
            }
          }, 10000);
          return;
        }

        await verifyWithBackend(session.access_token);
      } catch (err: any) {
        if (isMounted) {
          resolved = true;
          setStatus("error");
          setErrorMessage(err.message || "Failed to complete Google authentication.");
        }
      }
    }

    async function verifyStudentWithBackend(accessToken: string, phone?: string, studentId?: number) {
      if (!targetSlug) {
        setStatus("error");
        setErrorMessage("Missing library identifier for student sign-in.");
        return;
      }
      try {
        const res = await fetch(`/api/libraries/${encodeURIComponent(targetSlug)}/student/auth`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "google_login",
            access_token: accessToken,
            phone: phone || undefined,
            student_id: studentId || undefined,
          }),
        });
        const data = await res.json();

        if (data.needsPhoneLink || data.needsMemberSelection) {
          if (isMounted) {
            setPendingToken(accessToken);
            setGoogleEmail(data.email || "");
            setMemberOptions(Array.isArray(data.members) ? data.members : []);
            setLinkError(data.needsPhoneLink && phone ? data.error || null : null);
            setStatus("needs_link");
          }
          return;
        }

        if (!res.ok) {
          throw new Error(data.error || "Unable to sign in to your student account.");
        }

        if (isMounted) {
          const safeDest = safeRelativeRedirect(nextUrl, `/l/${encodeURIComponent(targetSlug)}/student`);
          setUserRole("student");
          setDestinationUrl(safeDest);
          setStatus("success");
          if (typeof window !== "undefined") {
            window.location.replace(safeDest);
          }
        }
      } catch (err: unknown) {
        if (isMounted) {
          setStatus("error");
          setErrorMessage(err instanceof Error ? err.message : "Student Google sign-in failed.");
        }
      }
    }

    async function verifyWithBackend(accessToken: string) {
      if (resolved) return;
      resolved = true;
      if (isStudentMode) {
        await verifyStudentWithBackend(accessToken);
        return;
      }
      try {
        const res = await fetch("/api/auth/google-session", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            access_token: accessToken,
            target_slug: targetSlug || undefined,
          }),
        });

        const data = await res.json();

        if (!res.ok) {
          throw new Error(data.error || "Authentication verification rejected by server.");
        }

        if (isMounted) {
          const isSuper = data.user.role === "superadmin" || Boolean(data.user.isMaster);
          setUserRole(data.user.role);
          const resolvedSlug = data.user.slug || targetSlug || "target-library";

          // Sync client-side session state
          if (isSuper) {
            setSuperAdminMasterSession(true);
            if (typeof window !== "undefined") {
              sessionStorage.setItem("target_lib_admin_override", "true");
              localStorage.setItem("target_lib_admin_override", "true");
            }
          }

          setStoredSession({
            role: data.user.role,
            libraryId: data.user.libraryId || "",
            librarySlug: resolvedSlug,
            username: data.user.username,
            fullName: data.user.fullName,
            isMaster: isSuper,
            token: data.token,
          });

          if (typeof window !== "undefined") {
            sessionStorage.setItem("target_lib_auth", "true");
            sessionStorage.setItem("target_lib_owner_auth", "true");
            localStorage.setItem("target_lib_auth", "true");
            localStorage.setItem("target_lib_owner_auth", "true");
            localStorage.setItem("library_last_slug", resolvedSlug);
            localStorage.setItem("library_last_role", "owner");
            window.dispatchEvent(new Event("auth-changed"));
          }

          // Determine final redirect URL
          const destination =
            nextUrl && nextUrl !== "/login"
              ? nextUrl
              : isSuper && (!targetSlug || targetSlug === "target-library")
              ? "/superadmin"
              : `/l/${resolvedSlug}`;

          setDestinationUrl(destination);
          setStatus("success");

          // Immediate redirect with zero delay
          if (typeof window !== "undefined") {
            window.location.replace(destination);
          }
        }
      } catch (err: any) {
        if (isMounted) {
          setStatus("error");
          setErrorMessage(err.message || "Google authorization failed.");
        }
      }
    }

    handleAuth();

    return () => {
      isMounted = false;
    };
  }, [nextUrl, targetSlug, isStudentMode]);

  const handleLinkSubmit = async (e: React.FormEvent, chosenStudentId?: number) => {
    e.preventDefault();
    if (!pendingToken || !targetSlug) return;
    const cleanPhone = linkPhone.replace(/\D/g, "").slice(-10);
    if (cleanPhone.length !== 10) {
      setLinkError("Please enter your registered 10-digit mobile number.");
      return;
    }
    setLinking(true);
    setLinkError(null);
    try {
      const res = await fetch(`/api/libraries/${encodeURIComponent(targetSlug)}/student/auth`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "google_login",
          access_token: pendingToken,
          phone: cleanPhone,
          student_id: chosenStudentId,
        }),
      });
      const data = await res.json();
      if (data.needsMemberSelection) {
        setMemberOptions(Array.isArray(data.members) ? data.members : []);
        return;
      }
      if (!res.ok) {
        setLinkError(data.error || "Could not link this mobile number.");
        return;
      }
      const safeDest = safeRelativeRedirect(nextUrl, `/l/${encodeURIComponent(targetSlug)}/student`);
      setUserRole("student");
      setDestinationUrl(safeDest);
      setStatus("success");
      if (typeof window !== "undefined") {
        window.location.replace(safeDest);
      }
    } catch (err: unknown) {
      setLinkError(err instanceof Error ? err.message : "Network error while linking account.");
    } finally {
      setLinking(false);
    }
  };

  return (
    <div className="min-h-screen bg-neutral-950 text-white flex flex-col items-center justify-center p-4">
      <div className="bg-neutral-900 border border-neutral-800 rounded-3xl p-8 max-w-md w-full shadow-2xl text-center space-y-6">
        {status === "processing" && (
          <>
            <div className="w-16 h-16 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-400 flex items-center justify-center mx-auto animate-pulse">
              <svg className="w-8 h-8 animate-spin" viewBox="0 0 24 24" fill="none">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
              </svg>
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-neutral-100">
                Verifying Google Credentials
              </h1>
              <p className="text-xs text-neutral-400 mt-2 leading-relaxed">
                Confirming authorization with Supabase and signing in to your library portal...
              </p>
            </div>
          </>
        )}

        {status === "needs_link" && (
          <div className="space-y-4 text-left">
            <div className="text-center space-y-1.5">
              <div className="w-14 h-14 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 flex items-center justify-center text-2xl mx-auto">
                🔗
              </div>
              <h1 className="text-lg font-black tracking-tight text-white">
                Link Your Student Account
              </h1>
              <p className="text-xs text-neutral-400 leading-relaxed">
                Signed in as <span className="text-neutral-200 font-semibold">{googleEmail}</span>.
                {memberOptions.length > 0
                  ? " Select which student profile belongs to you:"
                  : " Enter your registered 10-digit mobile number once to connect your seat & receipts."}
              </p>
            </div>

            {linkError && (
              <div className="p-3 rounded-xl bg-rose-950/50 border border-rose-800/60 text-rose-200 text-xs leading-relaxed">
                {linkError}
              </div>
            )}

            {memberOptions.length > 0 ? (
              <div className="space-y-2">
                {memberOptions.map((m) => (
                  <button
                    key={m.student_id}
                    type="button"
                    disabled={linking}
                    onClick={(e) => handleLinkSubmit(e, m.student_id)}
                    className="w-full py-3 px-4 rounded-xl bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 text-white text-xs font-bold flex items-center justify-between cursor-pointer disabled:opacity-50"
                  >
                    <span>
                      {m.displayName} <span className="text-neutral-400 font-mono">#{m.student_id}</span>
                    </span>
                    <span className="text-emerald-400">
                      {m.hasLinkedEmail ? "Linked" : "Link →"}
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <form onSubmit={(e) => handleLinkSubmit(e)} className="space-y-3">
                <input
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  placeholder="10-digit registered mobile"
                  value={linkPhone}
                  onChange={(e) => setLinkPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
                  required
                  className="w-full rounded-xl bg-neutral-950 border border-neutral-700 px-4 py-3 text-center text-sm font-mono tracking-widest text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                <button
                  type="submit"
                  disabled={linking}
                  className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                >
                  {linking ? "Linking Account..." : "Verify & Open My Account →"}
                </button>
              </form>
            )}
          </div>
        )}

        {status === "success" && (
          <>
            <div className="w-16 h-16 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center text-3xl mx-auto">
              ✓
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-emerald-300">
                {userRole === "student"
                  ? "Student Verified!"
                  : userRole === "superadmin"
                  ? "SuperAdmin Verified!"
                  : "Owner Verified!"}
              </h1>
              <p className="text-xs text-neutral-400 mt-1">
                Authentication complete. Redirecting you now...
              </p>
            </div>
            <div className="pt-2">
              <a
                href={destinationUrl}
                className="inline-block w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs shadow-md transition text-center"
              >
                {userRole === "student"
                  ? "Open My Student Account"
                  : userRole === "superadmin"
                  ? "Open Console Now"
                  : "Open Library Dashboard"} &rarr;
              </a>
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
              <p className="text-xs text-neutral-300 bg-rose-950/40 border border-rose-900/50 p-3.5 rounded-xl leading-relaxed text-left">
                {errorMessage}
              </p>
            </div>
            <div className="pt-2 flex flex-col gap-2">
              {isStudentMode ? (
                <Link
                  href={safeRelativeRedirect(nextUrl, `/l/${encodeURIComponent(targetSlug)}/student`)}
                  className="w-full py-2.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition text-center"
                >
                  Back to Student Sign-In
                </Link>
              ) : (
                <>
                  <Link
                    href="/signup"
                    className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition text-center"
                  >
                    Register New Library with Google
                  </Link>
                  <Link
                    href="/login"
                    className="w-full py-2.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition text-center"
                  >
                    Sign In with Library Passcode
                  </Link>
                </>
              )}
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
