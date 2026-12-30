"use client";

import { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { setStoredSession } from "@/lib/auth";
import { SITE_URL } from "@/lib/site";
import { monthlyFeeForSeats } from "@/lib/pricing";
import { DEFAULT_SHIFTS } from "@/lib/tenant";
import { SectionConfig, ShiftConfig } from "@/lib/types";

function SignupContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const paramName = searchParams.get("name")?.trim() || "";
  const paramSlug = searchParams.get("slug")?.trim() || "";
  const paramParent = searchParams.get("parent")?.trim() || "";
  const paramRef = searchParams.get("ref")?.trim().toUpperCase() || "";

  // Form States
  const [name, setName] = useState(paramName);
  const [slug, setSlug] = useState(
    paramSlug ||
      paramName
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9\s-]/g, "")
        .replace(/\s+/g, "-")
        .replace(/-+/g, "-")
  );
  const [isSlugEdited, setIsSlugEdited] = useState(Boolean(paramSlug));
  const [city, setCity] = useState("Dehradun");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [totalSeats, setTotalSeats] = useState<number>(60);
  const [partitionMode, setPartitionMode] = useState<"single" | "multi">("single");
  const [restartPerHall, setRestartPerHall] = useState<boolean>(true);
  const [halls, setHalls] = useState<Array<{ id: string; name: string; count: number; color: string }>>([
    { id: "hall_a", name: "Hall A", count: 30, color: "emerald" },
    { id: "hall_b", name: "Hall B", count: 30, color: "blue" },
  ]);
  const [shiftMode, setShiftMode] = useState<"default" | "full_only">("default");
  const [shifts, setShifts] = useState<ShiftConfig[]>(DEFAULT_SHIFTS);
  const [upiId, setUpiId] = useState("");
  const [upiName, setUpiName] = useState("");
  const [ownerPassword, setOwnerPassword] = useState("");
  const [staffPassword, setStaffPassword] = useState("");
  const [showOwnerPassword, setShowOwnerPassword] = useState(false);
  const [showStaffPassword, setShowStaffPassword] = useState(false);
  const [ownerEmail, setOwnerEmail] = useState("");
  const [referralCode, setReferralCode] = useState(paramRef);
  const [googleEmail, setGoogleEmail] = useState<string | null>(null);
  const [googleAccessToken, setGoogleAccessToken] = useState<string | null>(null);
  const [googleLoading, setGoogleLoading] = useState(false);

  // Email OTP Verification State
  const [emailOtpChallengeToken, setEmailOtpChallengeToken] = useState<string | null>(null);
  const [emailOtpCode, setEmailOtpCode] = useState("");
  const [sendingEmailOtp, setSendingEmailOtp] = useState(false);
  const [verifyingEmailOtp, setVerifyingEmailOtp] = useState(false);
  const [verifiedEmailToken, setVerifiedEmailToken] = useState<string | null>(null);
  const [verifiedOtpEmail, setVerifiedOtpEmail] = useState<string | null>(null);
  const [emailOtpFeedback, setEmailOtpFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);

  useEffect(() => {
    if (paramName && !name) {
      setName(paramName);
      if (!isSlugEdited) {
        setSlug(
          paramName
            .toLowerCase()
            .trim()
            .replace(/[^a-z0-9\s-]/g, "")
            .replace(/\s+/g, "-")
            .replace(/-+/g, "-")
        );
      }
    }
    if (paramSlug && !slug) {
      setSlug(paramSlug);
      setIsSlugEdited(true);
    }
  }, [paramName, paramSlug]);

  const [submitting, setSubmitting] = useState(false);
  const [createdLibrary, setCreatedLibrary] = useState<{ slug: string; name: string; googleVerified?: boolean } | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Restore any form draft & check for returning Google OAuth session
  useEffect(() => {
    if (typeof window !== "undefined") {
      try {
        const draftRaw = sessionStorage.getItem("libraryos_signup_draft");
        if (draftRaw) {
          const draft = JSON.parse(draftRaw);
          if (draft.name) setName(draft.name);
          if (draft.slug) {
            setSlug(draft.slug);
            setIsSlugEdited(true);
          }
          if (draft.city) setCity(draft.city);
          if (draft.phone) setPhone(draft.phone);
          if (draft.address) setAddress(draft.address);
          if (draft.totalSeats) setTotalSeats(Number(draft.totalSeats));
          if (draft.upiId) setUpiId(draft.upiId);
          if (draft.upiName) setUpiName(draft.upiName);
          if (draft.ownerPassword) setOwnerPassword(draft.ownerPassword);
          if (draft.staffPassword) setStaffPassword(draft.staffPassword);
        }
      } catch {}
    }

    let active = true;
    async function checkGoogleSession() {
      try {
        if (typeof window !== "undefined") {
          const queryParams = new URLSearchParams(window.location.search);
          const hashParams = window.location.hash.length > 1
            ? new URLSearchParams(window.location.hash.substring(1))
            : null;
          const oauthError =
            queryParams.get("error_description") ||
            queryParams.get("error") ||
            hashParams?.get("error_description") ||
            hashParams?.get("error");
          if (oauthError && active) {
            setErrorMessage(`Google sign-in failed: ${oauthError}`);
          }
          const directToken = hashParams?.get("access_token");
          if (directToken) {
            const { data: userRes } = await supabase.auth.getUser(directToken);
            if (active && userRes?.user?.email) {
              const email = userRes.user.email.toLowerCase().trim();
              setGoogleEmail(email);
              setGoogleAccessToken(directToken);
              setOwnerEmail(email);
              return;
            }
          }
        }
        const { data: { session } } = await supabase.auth.getSession();
        if (active && session?.access_token && session.user?.email) {
          const email = session.user.email.toLowerCase().trim();
          setGoogleEmail(email);
          setGoogleAccessToken(session.access_token);
          setOwnerEmail(email);
        }
      } catch {}
    }
    checkGoogleSession();

    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active && session?.access_token && session.user?.email) {
        const email = session.user.email.toLowerCase().trim();
        setGoogleEmail(email);
        setGoogleAccessToken(session.access_token);
        setOwnerEmail(email);
      }
    });

    return () => {
      active = false;
      authListener.subscription.unsubscribe();
    };
  }, []);

  const handleGoogleVerify = async () => {
    setErrorMessage(null);
    setGoogleLoading(true);
    try {
      if (typeof window !== "undefined") {
        sessionStorage.setItem(
          "libraryos_signup_draft",
          JSON.stringify({
            name,
            slug,
            city,
            phone,
            address,
            totalSeats,
            upiId,
            upiName,
            ownerPassword,
            staffPassword,
          })
        );
      }
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/signup`,
          queryParams: {
            access_type: "offline",
            prompt: "select_account",
          },
        },
      });
      if (error) throw error;
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to start Google sign-in.");
      setGoogleLoading(false);
    }
  };

  const handleDisconnectGoogle = async () => {
    setGoogleEmail(null);
    setGoogleAccessToken(null);
    setOwnerEmail("");
    try {
      await supabase.auth.signOut();
    } catch {}
  };

  // Auto-generate slug from library name if not manually edited
  const handleNameChange = (val: string) => {
    setName(val);
    if (!isSlugEdited) {
      const generated = val
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9\s-]/g, "")
        .replace(/\s+/g, "-")
        .replace(/-+/g, "-");
      setSlug(generated);
    }
  };

  const handleSendSignupOtp = async () => {
    const cleanEmail = ownerEmail.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setEmailOtpFeedback({ type: "error", message: "Enter a valid Gmail or email address first." });
      return;
    }
    setSendingEmailOtp(true);
    setEmailOtpFeedback(null);
    try {
      const res = await fetch("/api/auth/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: cleanEmail, purpose: "signup" }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 503 || data.emailConfigured === false) {
          setEmailOtpFeedback({
            type: "error",
            message:
              "Email OTP is not enabled on the server yet. Use 'Continue with Google' above, or keep your Gmail here and set an Owner Password below — your Gmail will still be saved.",
          });
          return;
        }
        throw new Error(data.error || "Failed to send OTP");
      }
      setEmailOtpChallengeToken(data.otpChallengeToken);
      setEmailOtpCode("");
      setEmailOtpFeedback({
        type: "success",
        message: `6-digit code sent to ${data.maskedEmail}.`,
      });
    } catch (err: unknown) {
      setEmailOtpFeedback({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to send OTP",
      });
    } finally {
      setSendingEmailOtp(false);
    }
  };

  const handleVerifySignupOtp = async () => {
    if (!emailOtpChallengeToken || !/^\d{6}$/.test(emailOtpCode.trim())) {
      setEmailOtpFeedback({ type: "error", message: "Enter the 6-digit verification code." });
      return;
    }
    setVerifyingEmailOtp(true);
    setEmailOtpFeedback(null);
    try {
      const res = await fetch("/api/auth/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          otpChallengeToken: emailOtpChallengeToken,
          otp: emailOtpCode.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Invalid OTP code");
      setVerifiedEmailToken(data.verifiedEmailToken);
      setVerifiedOtpEmail(data.email);
      setOwnerEmail(data.email);
      setEmailOtpChallengeToken(null);
      setEmailOtpCode("");
      setEmailOtpFeedback(null);
    } catch (err: unknown) {
      setEmailOtpFeedback({
        type: "error",
        message: err instanceof Error ? err.message : "OTP verification failed",
      });
    } finally {
      setVerifyingEmailOtp(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !slug.trim()) {
      setErrorMessage("Please enter both Library Name and a unique Web Slug.");
      return;
    }
    const hasVerifiedEmail = Boolean(googleEmail || verifiedOtpEmail);
    if (!staffPassword.trim()) {
      setErrorMessage("Please set a Reception Staff Password.");
      return;
    }
    if (!hasVerifiedEmail && !ownerPassword.trim()) {
      setErrorMessage("Please set an Owner Password (or verify your Google/Email account above).");
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);

    let computedSections: SectionConfig[] | undefined;
    let effectiveTotalSeats = Number(totalSeats);
    if (partitionMode === "multi" && halls.length > 0) {
      let cursor = 1;
      computedSections = halls.map((h, idx) => {
        const count = Math.max(1, Number(h.count) || 1);
        const from_seat = cursor;
        const to_seat = cursor + count - 1;
        cursor = to_seat + 1;
        return {
          id: h.id || `hall_${idx + 1}`,
          name: h.name.trim() || `Hall ${idx + 1}`,
          from_seat,
          to_seat,
          color: h.color || "emerald",
          restart_numbering: restartPerHall,
        };
      });
      effectiveTotalSeats = cursor - 1;
    }

    const effectiveShifts =
      shiftMode === "full_only"
        ? shifts.filter((s) => s.id === "full_day")
        : shifts;

    try {
      const res = await fetch("/api/libraries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          slug: slug.trim(),
          city: city.trim(),
          phone: phone.trim(),
          address: address.trim(),
          total_seats: effectiveTotalSeats,
          shifts_config: effectiveShifts,
          sections_config: computedSections,
          upi_id: upiId.trim() || null,
          upi_name: upiName.trim() || name.trim(),
          owner_email: (googleEmail || verifiedOtpEmail || ownerEmail).trim() || null,
          google_access_token: googleAccessToken || undefined,
          verified_email_token: verifiedEmailToken || undefined,
          owner_password: ownerPassword.trim(),
          staff_password: staffPassword.trim(),
          monthly_fee: paramParent ? 299 : monthlyFeeForSeats(Number(totalSeats)),
          parent_slug: paramParent || undefined,
          referral_code: referralCode.trim().toUpperCase() || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to register library");

      // Save to localStorage immediately so login page remembers it forever
      if (typeof window !== "undefined") {
        sessionStorage.removeItem("libraryos_signup_draft");
        localStorage.setItem("library_last_slug", data.library.slug);
        if (data.googleVerified && data.token && data.user) {
          setStoredSession({
            role: "owner",
            libraryId: data.library.id,
            librarySlug: data.library.slug,
            username: data.user.username,
            fullName: data.user.fullName,
            isMaster: false,
            token: data.token,
          });
          sessionStorage.setItem("target_lib_auth", "true");
          sessionStorage.setItem("target_lib_owner_auth", "true");
          localStorage.setItem("target_lib_auth", "true");
          localStorage.setItem("target_lib_owner_auth", "true");
          localStorage.setItem("library_last_role", "owner");
          window.dispatchEvent(new Event("auth-changed"));
        }
      }

      setCreatedLibrary({
        slug: data.library.slug,
        name: data.library.name,
        googleVerified: Boolean(data.googleVerified),
      });
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Error creating library");
    } finally {
      setSubmitting(false);
    }
  };

  const origin = typeof window !== "undefined" ? window.location.origin : SITE_URL;

  return (
    <main className="min-h-screen bg-background text-foreground py-10 px-4">
      <div className="max-w-xl mx-auto space-y-6">
        {/* Header Branding */}
        <div className="text-center space-y-1.5">
          <Link href="/" className="inline-flex items-center gap-2 mb-2 group">
            <span className="text-2xl p-2 rounded-2xl bg-rose-500/10 border border-rose-500/20 group-hover:scale-105 transition-transform">
              📚
            </span>
            <span className="font-extrabold text-base tracking-widest text-transparent bg-clip-text bg-gradient-to-r from-rose-600 to-amber-500">
              KAROPADHAI
            </span>
          </Link>
          <h1 className="text-2xl md:text-3xl font-black tracking-tight">
            Register Your Library
          </h1>
          <p className="text-xs text-text-muted">
            Start your <span className="text-rose-600 dark:text-rose-400 font-bold">21-Day Free Trial</span>. Set up in 60 seconds with zero credit card required.
          </p>
          {paramParent && (
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky-500/10 border border-sky-500/30 text-sky-700 dark:text-sky-300 text-[11px] font-bold">
              <span>🏢</span> Adding new branch under <span className="font-mono">{paramParent}</span> (₹299/mo multi-branch rate)
            </div>
          )}
        </div>

        {createdLibrary ? (
          /* Success Screen */
          <div className="bg-card-bg border-2 border-emerald-500/40 rounded-3xl p-6 sm:p-8 shadow-2xl text-center space-y-5 animate-in zoom-in-95 duration-200">
            <div className="w-16 h-16 bg-emerald-500/15 text-emerald-500 text-3xl rounded-full flex items-center justify-center mx-auto border border-emerald-500/30">
              ✓
            </div>
            <div>
              <h2 className="text-xl font-black text-text-main">
                {createdLibrary.name} is Live!
              </h2>
              <p className="text-xs text-text-muted mt-1">
                Your dedicated workspace and cinema seat matrix are fully pre-configured.
              </p>
            </div>

            {/* Links Box */}
            <div className="p-4 rounded-2xl bg-neutral-500/5 border border-panel-border text-left text-xs space-y-3">
              <div>
                <span className="text-[10px] font-bold text-text-muted uppercase block">
                  1. Your Librarian Desk Portal
                </span>
                <span className="font-mono font-bold text-rose-600 dark:text-rose-400 text-xs break-all">
                  {origin}/l/{createdLibrary.slug}
                </span>
              </div>

              <div>
                <span className="text-[10px] font-bold text-text-muted uppercase block">
                  2. Student Entrance Door QR URL
                </span>
                <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400 text-xs break-all">
                  {origin}/l/{createdLibrary.slug}/join
                </span>
              </div>

              <div>
                <span className="text-[10px] font-bold text-text-muted uppercase block">
                  3. Library Owner Settings
                </span>
                <span className="font-mono font-semibold text-sky-600 dark:text-sky-400 text-xs break-all">
                  {origin}/l/{createdLibrary.slug}/settings
                </span>
              </div>
            </div>

            {/* Direct Action Buttons */}
            <div className="flex flex-col sm:flex-row items-center gap-3 pt-2">
              {createdLibrary.googleVerified ? (
                <Link
                  href={`/l/${createdLibrary.slug}`}
                  className="w-full py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs shadow-md transition active:scale-95 text-center flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>🚀</span> Open My Library Desk (Signed In) &rarr;
                </Link>
              ) : (
                <>
                  <Link
                    href={`/login?slug=${encodeURIComponent(createdLibrary.slug)}`}
                    className="w-full py-3.5 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white font-extrabold text-xs shadow-md transition active:scale-95 text-center flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <span>🔑</span> Sign In to Desk Portal &rarr;
                  </Link>
                  <Link
                    href={`/l/${createdLibrary.slug}`}
                    className="w-full py-3.5 rounded-2xl border border-panel-border bg-card-bg hover:bg-neutral-500/10 text-xs font-bold transition text-center flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <span>🪑</span> Direct Desk Matrix &rarr;
                  </Link>
                </>
              )}
            </div>
          </div>
        ) : (
          /* Registration Form */
          <form onSubmit={handleSubmit} className="bg-card-bg border border-panel-border rounded-3xl p-6 sm:p-7 shadow-sm space-y-6">
            {errorMessage && (
              <div className="p-3.5 bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs rounded-xl font-medium">
                ⚠️ {errorMessage}
              </div>
            )}

            {/* Google Owner Verification Banner */}
            <div className="p-4 rounded-2xl border border-panel-border bg-neutral-500/5 space-y-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <div className="text-xs font-extrabold text-text-main flex items-center gap-1.5">
                    <span>🔐</span> Owner Google Account (Recommended)
                  </div>
                  <p className="text-[11px] text-text-muted mt-0.5">
                    Verify your Google account for 1-click secure owner login and instant desk access.
                  </p>
                </div>
                {googleEmail && (
                  <span className="text-[10px] font-extrabold px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                    ✓ Verified
                  </span>
                )}
              </div>

              {googleEmail ? (
                <div className="flex items-center justify-between gap-2 bg-background border border-emerald-500/30 rounded-xl px-3.5 py-2 text-xs">
                  <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-300 truncate">
                    {googleEmail}
                  </span>
                  <button
                    type="button"
                    onClick={handleDisconnectGoogle}
                    className="text-[11px] font-bold text-text-muted hover:text-rose-500 transition cursor-pointer shrink-0"
                  >
                    Change
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={handleGoogleVerify}
                    disabled={googleLoading}
                    className="w-full py-2.5 px-4 rounded-xl bg-background hover:bg-neutral-500/10 border border-panel-border text-xs font-extrabold text-text-main flex items-center justify-center gap-2.5 shadow-2xs transition active:scale-99 cursor-pointer disabled:opacity-60"
                  >
                    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                    </svg>
                    {googleLoading ? "Connecting to Google..." : "Continue with Google (Verify Owner)"}
                  </button>
                  {verifiedOtpEmail ? (
                    <div className="flex items-center justify-between bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-3.5 py-2.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-emerald-600 font-bold text-sm">✓</span>
                        <span className="text-xs font-bold text-text-main truncate">
                          Verified via Email OTP: {verifiedOtpEmail}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setVerifiedOtpEmail(null);
                          setVerifiedEmailToken(null);
                        }}
                        className="text-[11px] font-bold text-text-muted hover:text-rose-500 cursor-pointer shrink-0 ml-2"
                      >
                        Change
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="flex gap-2">
                        <input
                          type="email"
                          placeholder="Or enter Owner Gmail (e.g. owner@gmail.com)"
                          value={ownerEmail}
                          onChange={(e) => {
                            setOwnerEmail(e.target.value);
                            setEmailOtpChallengeToken(null);
                            setEmailOtpFeedback(null);
                          }}
                          className="flex-1 bg-background border border-panel-border rounded-xl px-3.5 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-sky-500"
                        />
                        <button
                          type="button"
                          onClick={handleSendSignupOtp}
                          disabled={sendingEmailOtp || !ownerEmail.trim()}
                          className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-bold transition disabled:opacity-50 cursor-pointer shrink-0"
                        >
                          {sendingEmailOtp ? "Sending..." : emailOtpChallengeToken ? "Resend OTP" : "Verify Email (OTP)"}
                        </button>
                      </div>

                      {emailOtpChallengeToken && (
                        <div className="flex gap-2">
                          <input
                            type="text"
                            inputMode="numeric"
                            maxLength={6}
                            placeholder="Enter 6-digit OTP"
                            value={emailOtpCode}
                            onChange={(e) => setEmailOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                            className="flex-1 bg-background border border-sky-500/40 rounded-xl px-3.5 py-2 text-xs font-mono font-bold tracking-widest focus:outline-none focus:ring-2 focus:ring-sky-500"
                          />
                          <button
                            type="button"
                            onClick={handleVerifySignupOtp}
                            disabled={verifyingEmailOtp || emailOtpCode.length !== 6}
                            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold transition disabled:opacity-50 cursor-pointer shrink-0"
                          >
                            {verifyingEmailOtp ? "Checking..." : "Confirm OTP"}
                          </button>
                        </div>
                      )}

                      {emailOtpFeedback && (
                        <p className={`text-[11px] font-semibold ${emailOtpFeedback.type === "error" ? "text-rose-500" : "text-emerald-600"}`}>
                          {emailOtpFeedback.message}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Section 1: Library Identity */}
            <div className="space-y-4">
              <div className="font-extrabold text-xs uppercase tracking-wider text-text-muted flex items-center gap-1.5 pb-2 border-b border-panel-border">
                <span>🏢</span> 1. Library Information
              </div>

              <div>
                <label className="text-[11px] font-bold text-text-muted uppercase tracking-wider block mb-1">
                  Library Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Apex Study Hub"
                  value={name}
                  onChange={(e) => handleNameChange(e.target.value)}
                  className="w-full bg-background border border-panel-border rounded-xl px-3.5 py-2.5 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>

              {/* URL Slug Preview */}
              <div>
                <label className="text-[11px] font-bold text-text-muted uppercase tracking-wider block mb-1">
                  Your Dedicated Web Address (Slug) *
                </label>
                <div className="flex items-center rounded-xl bg-background border border-panel-border overflow-hidden focus-within:ring-2 focus-within:ring-rose-500">
                  <span className="px-3 py-2 text-xs font-mono text-text-muted bg-neutral-500/5 border-r border-panel-border select-none">
                    /l/
                  </span>
                  <input
                    type="text"
                    required
                    value={slug}
                    onChange={(e) => {
                      setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"));
                      setIsSlugEdited(true);
                    }}
                    placeholder="apex-study-hub"
                    className="w-full bg-transparent px-3 py-2 text-xs font-mono text-text-main focus:outline-none"
                  />
                </div>
                <p className="text-[10px] text-text-muted mt-1 font-mono">
                  Live link will be: <span className="font-bold text-rose-600 dark:text-rose-400">{origin}/l/{slug || "your-library"}</span>
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold text-text-muted uppercase tracking-wider block mb-1">
                    City / Branch *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Dehradun"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full bg-background border border-panel-border rounded-xl px-3.5 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-rose-500"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-text-muted uppercase tracking-wider block mb-1">
                    Official WhatsApp / Phone *
                  </label>
                  <input
                    type="tel"
                    required
                    placeholder="10-digit mobile"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value.replace(/\D/g, ""))}
                    className="w-full bg-background border border-panel-border rounded-xl px-3.5 py-2 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-rose-500"
                  />
                </div>
              </div>
            </div>

            {/* Section 2: Seat Capacity & Partitions */}
            <div className="space-y-3.5">
              <div className="font-extrabold text-xs uppercase tracking-wider text-text-muted flex items-center justify-between pb-2 border-b border-panel-border">
                <span className="flex items-center gap-1.5"><span>🪑</span> 2. Seats &amp; Hall Partitions</span>
                <span className="text-base font-black font-mono text-rose-600 dark:text-rose-400">
                  {partitionMode === "multi"
                    ? halls.reduce((sum, h) => sum + Math.max(1, Number(h.count) || 0), 0)
                    : totalSeats}{" "}
                  Seats
                </span>
              </div>

              {/* 2-Section Seating Arrangement: 1. Normal vs 2. 1-N Per Hall */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setPartitionMode("single");
                    setRestartPerHall(false);
                  }}
                  className={`p-3 rounded-2xl border text-left transition cursor-pointer ${
                    partitionMode === "single"
                      ? "bg-rose-500/10 border-rose-500 ring-2 ring-rose-500/20"
                      : "bg-background border-panel-border hover:bg-neutral-500/5"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-text-main">1. Normal Seating</span>
                    <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-neutral-500/10 text-text-muted">
                      1 – {totalSeats}
                    </span>
                  </div>
                  <p className="text-[11px] text-text-muted mt-1 leading-snug">
                    Continuous seat numbers across your library (1 to {totalSeats}).
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPartitionMode("multi");
                    setRestartPerHall(true);
                  }}
                  className={`p-3 rounded-2xl border text-left transition cursor-pointer ${
                    partitionMode === "multi"
                      ? "bg-emerald-500/10 border-emerald-500 ring-2 ring-emerald-500/20"
                      : "bg-background border-panel-border hover:bg-neutral-500/5"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-text-main">2. 1–N Per Hall</span>
                    <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                      1–N each
                    </span>
                  </div>
                  <p className="text-[11px] text-text-muted mt-1 leading-snug">
                    Each hall/classroom starts from Seat 1 to N independently.
                  </p>
                </button>
              </div>

              {partitionMode === "single" ? (
                <>
                  <input
                    type="range"
                    min="10"
                    max="500"
                    step="5"
                    value={totalSeats}
                    onChange={(e) => setTotalSeats(Number(e.target.value))}
                    className="w-full accent-rose-600 cursor-pointer"
                  />

                  <div className="flex flex-wrap items-center gap-2">
                    {[30, 50, 80, 100, 150, 200, 300].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setTotalSeats(preset)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                          totalSeats === preset
                            ? "bg-rose-500/15 border-rose-500 text-rose-600 dark:text-rose-400 font-bold"
                            : "border-panel-border bg-background hover:bg-neutral-500/10 text-text-muted"
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <div className="space-y-3 bg-background border border-panel-border rounded-2xl p-3.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <label className="inline-flex items-center gap-2 text-xs font-bold text-text-main cursor-pointer">
                      <input
                        type="checkbox"
                        checked={restartPerHall}
                        onChange={(e) => setRestartPerHall(e.target.checked)}
                        className="rounded text-emerald-600 focus:ring-emerald-500"
                      />
                      <span>🔁 Restart 1–N numbering in each hall</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        const colors = ["emerald", "blue", "purple", "amber", "rose", "indigo"];
                        setHalls((prev) => [
                          ...prev,
                          {
                            id: `hall_${Date.now()}`,
                            name: `Hall ${String.fromCharCode(65 + prev.length)}`,
                            count: 30,
                            color: colors[prev.length % colors.length],
                          },
                        ]);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/30 text-[11px] font-bold cursor-pointer"
                    >
                      + Add Hall
                    </button>
                  </div>

                  <div className="space-y-2">
                    {(() => {
                      let cursor = 1;
                      return halls.map((h, idx) => {
                        const count = Math.max(1, Number(h.count) || 1);
                        const fromSeat = cursor;
                        const toSeat = cursor + count - 1;
                        cursor = toSeat + 1;
                        return (
                          <div key={h.id} className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
                            <input
                              type="text"
                              value={h.name}
                              onChange={(e) =>
                                setHalls((prev) =>
                                  prev.map((item, i) => (i === idx ? { ...item, name: e.target.value } : item))
                                )
                              }
                              placeholder={`Hall ${idx + 1}`}
                              className="flex-1 min-w-[120px] bg-card-bg border border-panel-border rounded-xl px-3 py-1.5 text-xs font-bold text-text-main"
                            />
                            <div className="flex items-center gap-1.5">
                              <input
                                type="number"
                                min={1}
                                max={500}
                                value={h.count}
                                onChange={(e) =>
                                  setHalls((prev) =>
                                    prev.map((item, i) =>
                                      i === idx ? { ...item, count: Math.max(1, Number(e.target.value) || 1) } : item
                                    )
                                  )
                                }
                                className="w-20 bg-card-bg border border-panel-border rounded-xl px-2.5 py-1.5 text-xs font-mono font-bold text-text-main"
                              />
                              <span className="text-[10px] font-mono text-text-muted whitespace-nowrap">
                                {restartPerHall ? `1–${count}` : `${fromSeat}–${toSeat}`}
                              </span>
                            </div>
                            {halls.length > 1 && (
                              <button
                                type="button"
                                onClick={() => setHalls((prev) => prev.filter((_, i) => i !== idx))}
                                className="px-2 py-1.5 rounded-lg text-xs text-text-muted hover:text-rose-500 cursor-pointer"
                                title="Remove hall"
                              >
                                ✕
                              </button>
                            )}
                          </div>
                        );
                      });
                    })()}
                  </div>
                </div>
              )}
            </div>

            {/* Section 2B: Timings & Shifts */}
            <div className="space-y-3.5">
              <div className="font-extrabold text-xs uppercase tracking-wider text-text-muted flex items-center justify-between pb-2 border-b border-panel-border">
                <span className="flex items-center gap-1.5"><span>🕒</span> 2B. Timings &amp; Shift Pricing</span>
              </div>

              <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-neutral-500/10 border border-panel-border text-xs">
                <button
                  type="button"
                  onClick={() => setShiftMode("default")}
                  className={`py-2 px-3 rounded-lg font-bold transition cursor-pointer ${
                    shiftMode === "default"
                      ? "bg-card-bg text-rose-600 dark:text-rose-400 shadow-2xs border border-panel-border"
                      : "text-text-muted hover:text-text-main"
                  }`}
                >
                  Full Day + Half-Day Shifts
                </button>
                <button
                  type="button"
                  onClick={() => setShiftMode("full_only")}
                  className={`py-2 px-3 rounded-lg font-bold transition cursor-pointer ${
                    shiftMode === "full_only"
                      ? "bg-card-bg text-rose-600 dark:text-rose-400 shadow-2xs border border-panel-border"
                      : "text-text-muted hover:text-text-main"
                  }`}
                >
                  Full Day Only
                </button>
              </div>

              <div className="space-y-2">
                {(shiftMode === "full_only" ? shifts.filter((s) => s.id === "full_day") : shifts).map((sh) => (
                  <div
                    key={sh.id}
                    className="p-3 rounded-xl bg-background border border-panel-border grid grid-cols-1 sm:grid-cols-12 gap-2 items-center text-xs"
                  >
                    <input
                      type="text"
                      value={sh.name}
                      onChange={(e) =>
                        setShifts((prev) =>
                          prev.map((item) => (item.id === sh.id ? { ...item, name: e.target.value } : item))
                        )
                      }
                      className="sm:col-span-4 bg-card-bg border border-panel-border rounded-lg px-2.5 py-1.5 font-bold text-text-main"
                    />
                    <div className="sm:col-span-4 flex items-center gap-1.5">
                      <input
                        type="time"
                        value={sh.start_time}
                        onChange={(e) =>
                          setShifts((prev) =>
                            prev.map((item) => (item.id === sh.id ? { ...item, start_time: e.target.value } : item))
                          )
                        }
                        className="flex-1 bg-card-bg border border-panel-border rounded-lg px-2 py-1 font-mono text-[11px]"
                      />
                      <span className="text-text-muted">–</span>
                      <input
                        type="time"
                        value={sh.end_time}
                        onChange={(e) =>
                          setShifts((prev) =>
                            prev.map((item) => (item.id === sh.id ? { ...item, end_time: e.target.value } : item))
                          )
                        }
                        className="flex-1 bg-card-bg border border-panel-border rounded-lg px-2 py-1 font-mono text-[11px]"
                      />
                    </div>
                    <div className="sm:col-span-4 flex items-center gap-1.5">
                      <div className="flex-1">
                        <span className="text-[9px] text-text-muted block">Base ₹</span>
                        <input
                          type="number"
                          min={0}
                          value={sh.base_price}
                          onChange={(e) =>
                            setShifts((prev) =>
                              prev.map((item) =>
                                item.id === sh.id ? { ...item, base_price: Number(e.target.value) || 0 } : item
                              )
                            )
                          }
                          className="w-full bg-card-bg border border-panel-border rounded-lg px-2 py-1 font-mono font-bold"
                        />
                      </div>
                      <div className="flex-1">
                        <span className="text-[9px] text-text-muted block">Sheet ₹</span>
                        <input
                          type="number"
                          min={0}
                          value={sh.sheet_price}
                          onChange={(e) =>
                            setShifts((prev) =>
                              prev.map((item) =>
                                item.id === sh.id ? { ...item, sheet_price: Number(e.target.value) || 0 } : item
                              )
                            )
                          }
                          className="w-full bg-card-bg border border-panel-border rounded-lg px-2 py-1 font-mono font-bold"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Section 3: Direct UPI Soundbox */}
            <div className="space-y-4">
              <div className="font-extrabold text-xs uppercase tracking-wider text-text-muted flex items-center gap-1.5 pb-2 border-b border-panel-border">
                <span>🔊</span> 3. Desk Soundbox &amp; UPI ID (0% Fees)
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold text-text-muted uppercase tracking-wider block mb-1">
                    Desk UPI ID / VPA
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. apexlibrary@okicici"
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    className="w-full bg-background border border-panel-border rounded-xl px-3.5 py-2 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-rose-500"
                  />
                  <p className="text-[10px] text-text-muted mt-1">
                    Direct deposits into your Paytm or PhonePe Soundbox.
                  </p>
                </div>
                <div>
                  <label className="text-[11px] font-bold text-text-muted uppercase tracking-wider block mb-1">
                    Merchant Name
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Apex Study Hub"
                    value={upiName}
                    onChange={(e) => setUpiName(e.target.value)}
                    className="w-full bg-background border border-panel-border rounded-xl px-3.5 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-rose-500"
                  />
                </div>
              </div>
            </div>

            {/* Section 4: Passwords & Access Separation */}
            <div className="space-y-4">
              <div className="font-extrabold text-xs uppercase tracking-wider text-text-muted flex items-center gap-1.5 pb-2 border-b border-panel-border">
                <span>🔐</span> 4. Owner vs. Staff Passwords
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold text-text-muted uppercase tracking-wider block mb-1">
                    🤝 Partner / Referral Code (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. KP-MANAS1234"
                    value={referralCode}
                    onChange={(e) => setReferralCode(e.target.value.toUpperCase())}
                    className="w-full bg-background border border-panel-border rounded-xl px-3.5 py-2 text-xs font-mono uppercase focus:outline-none focus:ring-2 focus:ring-rose-500"
                  />
                  <p className="text-[10px] text-text-muted mt-1">
                    Introduced by a Karo Padhai Partner? Enter their referral code.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold text-text-muted uppercase tracking-wider block mb-1">
                    👑 Owner Master Password {googleEmail || verifiedOtpEmail ? "(Optional)" : "*"}
                  </label>
                  <div className="relative">
                    <input
                      type={showOwnerPassword ? "text" : "password"}
                      required={!(googleEmail || verifiedOtpEmail)}
                      placeholder={googleEmail || verifiedOtpEmail ? "Optional — or set later in Settings" : "Owner secret passcode"}
                      value={ownerPassword}
                      onChange={(e) => setOwnerPassword(e.target.value)}
                      className="w-full bg-background border border-panel-border rounded-xl pl-3.5 pr-10 py-2 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-sky-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowOwnerPassword((prev) => !prev)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-text-muted hover:text-text-main px-1 py-0.5 cursor-pointer"
                      aria-label={showOwnerPassword ? "Hide owner password" : "Show owner password"}
                      title={showOwnerPassword ? "Hide password" : "Show password"}
                    >
                      {showOwnerPassword ? "🙈" : "👁️"}
                    </button>
                  </div>
                  <p className="text-[10px] text-text-muted mt-1">
                    For editing seats, pricing, and resetting staff passwords.
                  </p>
                </div>
                <div>
                  <label className="text-[11px] font-bold text-text-muted uppercase tracking-wider block mb-1">
                    👨‍💼 Reception Staff Password *
                  </label>
                  <div className="relative">
                    <input
                      type={showStaffPassword ? "text" : "password"}
                      required
                      placeholder="Desk staff passcode"
                      value={staffPassword}
                      onChange={(e) => setStaffPassword(e.target.value)}
                      className="w-full bg-background border border-panel-border rounded-xl pl-3.5 pr-10 py-2 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-rose-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowStaffPassword((prev) => !prev)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-text-muted hover:text-text-main px-1 py-0.5 cursor-pointer"
                      aria-label={showStaffPassword ? "Hide staff password" : "Show staff password"}
                      title={showStaffPassword ? "Hide password" : "Show password"}
                    >
                      {showStaffPassword ? "🙈" : "👁️"}
                    </button>
                  </div>
                  <p className="text-[10px] text-text-muted mt-1">
                    Passcode given to your desk staff for daily seat booking.
                  </p>
                </div>
              </div>
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-4 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white font-extrabold text-sm shadow-lg transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
            >
              {submitting ? "Provisioning Your Library..." : "Launch My Library (Start Free Trial) 🚀"}
            </button>

            <div className="text-center text-[11px] text-text-muted pt-1">
              Already have a registered library?{" "}
              <Link href="/login" className="font-bold underline text-rose-600 dark:text-rose-400 hover:text-text-main">
                Sign in to your library portal &rarr;
              </Link>
            </div>
          </form>
        )}
      </div>
    </main>
  );
}

export default function LibrarySignupPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-background flex items-center justify-center p-4">
          <div className="w-8 h-8 border-3 border-rose-500 border-t-transparent rounded-full animate-spin"></div>
        </main>
      }
    >
      <SignupContent />
    </Suspense>
  );
}
