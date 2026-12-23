"use client";

import { useCallback, useEffect, useState, use, Suspense } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabase";
import LibraryLogo from "@/lib/LibraryLogo";
import ThemeToggle from "@/lib/ThemeToggle";
import StudentAiStudyHub from "@/components/StudentAiStudyHub";
import { getShiftDisplayLabel } from "@/lib/shifts";
import { DEFAULT_SHIFTS } from "@/lib/tenant";
import type { ShiftConfig } from "@/lib/types";

interface StudentReceiptItem {
  id: string;
  receipt_no: number;
  seat_id: number | null;
  seat_number?: number | null;
  subscription_type: string | null;
  shift_type: string | null;
  has_sheet?: boolean | null;
  amount_paid: number | null;
  start_date: string;
  end_date: string;
  payment_mode: string | null;
  utr_number?: string | null;
  is_vacated?: boolean | null;
}

interface PendingAdmission {
  id: string;
  amount_paid: number;
  utr_number: string | null;
  status: string;
  created_at: string;
}

interface StudentReviewRecord {
  id: string;
  rating: number;
  title: string | null;
  comment: string;
  display_name: string;
  exam_tag: string | null;
  owner_reply: string | null;
  owner_replied_at: string | null;
  is_hidden?: boolean;
  created_at: string;
  updated_at: string;
}

interface PublicLibrarySummary {
  slug: string;
  name: string;
  city: string | null;
  logo_url?: string | null;
}

interface StudentAccountData {
  success: boolean;
  authMethod: "google" | "pin";
  library: {
    id: string;
    name: string;
    slug: string;
    city: string | null;
    phone: string | null;
    address: string | null;
    logo_url?: string | null;
  };
  settings?: {
    shifts_config?: ShiftConfig[];
    website_config?: {
      timings?: string;
      amenities?: string[];
    } | null;
  } | null;
  member: {
    student_id: number;
    name: string;
    default_display_name: string;
    phone: string | null;
    email: string | null;
    has_pin: boolean;
    aadhar_no: string | null;
    date_of_joining: string | null;
    created_at: string | null;
  };
  activeSeat: {
    seat_number: number;
    seat_id: number | null;
  } | null;
  latestReceipt: StudentReceiptItem | null;
  receipts: StudentReceiptItem[];
  pendingAdmissions: PendingAdmission[];
  daysRemaining: number;
  status: "active" | "expiring_soon" | "expired" | "pending_verification" | "not_found";
  myReview: StudentReviewRecord | null;
  reviewsAvailable: boolean;
}

function formatSlugFallback(slug: string): string {
  return slug
    .split("-")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function StudentPortalContent({ slug }: { slug: string }) {
  const pathname = usePathname() || "";
  const searchParams = useSearchParams();
  const claimToken = searchParams.get("claim") || "";
  const isSubdomainRoute = !pathname.startsWith("/l/");
  const basePath = isSubdomainRoute ? "" : `/l/${encodeURIComponent(slug)}`;
  const siteHref = isSubdomainRoute ? "/" : `${basePath}/site`;
  const joinHref = `${basePath}/join`;
  const studentSelfPath = isSubdomainRoute ? "/student" : `/l/${encodeURIComponent(slug)}/student`;

  const [checking, setChecking] = useState(true);
  const [data, setData] = useState<StudentAccountData | null>(null);
  const [publicLib, setPublicLib] = useState<PublicLibrarySummary | null>(null);
  const [authTab, setAuthTab] = useState<"pin" | "google">("pin");
  const [activeTab, setActiveTab] = useState<"ai_hub" | "receipts" | "review" | "security">("ai_hub");

  // WhatsApp Claim Link activation state
  const [claimInfo, setClaimInfo] = useState<{
    student_id: number;
    firstName: string;
    maskedPhone: string;
    libraryName: string;
    hasPin: boolean;
    hasEmail: boolean;
  } | null>(null);
  const [claimError, setClaimError] = useState<string | null>(null);
  const [claimPin, setClaimPin] = useState("");
  const [claimPinConfirm, setClaimPinConfirm] = useState("");
  const [claimSaving, setClaimSaving] = useState(false);

  // Login states
  const [googleLoading, setGoogleLoading] = useState(false);
  const [linkingGoogle, setLinkingGoogle] = useState(false);
  const [phone, setPhone] = useState("");
  const [pin, setPin] = useState("");
  const [loginLoading, setLoginLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // PIN management state
  const [newPin, setNewPin] = useState("");
  const [pinSaving, setPinSaving] = useState(false);
  const [pinMsg, setPinMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Review state
  const [rating, setRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState("");
  const [reviewComment, setReviewComment] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [examTag, setExamTag] = useState("");
  const [reviewSaving, setReviewSaving] = useState(false);
  const [reviewMsg, setReviewMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const loadAccount = useCallback(async () => {
    setChecking(true);
    try {
      const res = await fetch(`/api/libraries/${encodeURIComponent(slug)}/student`, {
        cache: "no-store",
      });
      if (res.status === 401) {
        setData(null);
        return;
      }
      const json = (await res.json()) as StudentAccountData & { error?: string };
      if (!res.ok) {
        setData(null);
        setAuthError(json.error || "Could not load your account.");
        return;
      }
      setData(json);
      setAuthError(null);

      if (json.myReview) {
        setRating(json.myReview.rating);
        setReviewTitle(json.myReview.title || "");
        setReviewComment(json.myReview.comment || "");
        setDisplayName(json.myReview.display_name || json.member.default_display_name);
        setExamTag(json.myReview.exam_tag || "");
      } else {
        setDisplayName(json.member.default_display_name || "");
      }
    } catch {
      setData(null);
    } finally {
      setChecking(false);
    }
  }, [slug]);

  useEffect(() => {
    let active = true;

    fetch(`/api/libraries/${encodeURIComponent(slug)}/settings`, { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok || !active) return;
        const json = (await res.json()) as { library?: PublicLibrarySummary };
        if (active && json.library) {
          setPublicLib(json.library);
        }
      })
      .catch(() => {
        // Fallback to formatted slug
      });

    if (claimToken) {
      fetch(`/api/libraries/${encodeURIComponent(slug)}/student/auth`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "inspect_claim", claim_token: claimToken }),
      })
        .then(async (res) => {
          const json = (await res.json()) as {
            valid?: boolean;
            error?: string;
            student_id?: number;
            firstName?: string;
            maskedPhone?: string;
            libraryName?: string;
            hasPin?: boolean;
            hasEmail?: boolean;
          };
          if (!active) return;
          if (!res.ok || !json.valid) {
            setClaimError(json.error || "This activation link is invalid or expired.");
            setClaimInfo(null);
            return;
          }
          setClaimInfo({
            student_id: json.student_id || 0,
            firstName: json.firstName || "Student",
            maskedPhone: json.maskedPhone || "••••",
            libraryName: json.libraryName || slug,
            hasPin: Boolean(json.hasPin),
            hasEmail: Boolean(json.hasEmail),
          });
          setClaimError(null);
        })
        .catch(() => {
          if (active) setClaimError("Could not verify activation link right now.");
        })
        .finally(() => {
          if (active) setChecking(false);
        });
      return () => {
        active = false;
      };
    }

    fetch(`/api/libraries/${encodeURIComponent(slug)}/student`, { cache: "no-store" })
      .then(async (res) => {
        if (!active) return;
        if (res.status === 401) {
          setData(null);
          return;
        }
        const json = (await res.json()) as StudentAccountData & { error?: string };
        if (!active) return;
        if (!res.ok) {
          setData(null);
          setAuthError(json.error || "Could not load your account.");
          return;
        }
        setData(json);
        setAuthError(null);
        if (json.myReview) {
          setRating(json.myReview.rating);
          setReviewTitle(json.myReview.title || "");
          setReviewComment(json.myReview.comment || "");
          setDisplayName(json.myReview.display_name || json.member.default_display_name);
          setExamTag(json.myReview.exam_tag || "");
        } else {
          setDisplayName(json.member.default_display_name || "");
        }
      })
      .catch(() => {
        if (active) setData(null);
      })
      .finally(() => {
        if (active) setChecking(false);
      });

    return () => {
      active = false;
    };
  }, [slug, claimToken]);

  const handleClaimActivate = async (e: React.FormEvent) => {
    e.preventDefault();
    setClaimError(null);
    if (!/^\d{4,6}$/.test(claimPin.trim())) {
      setClaimError("Please choose a 4 to 6 digit numeric PIN.");
      return;
    }
    if (claimPin.trim() !== claimPinConfirm.trim()) {
      setClaimError("PIN and Confirm PIN do not match.");
      return;
    }
    setClaimSaving(true);
    try {
      const res = await fetch(`/api/libraries/${encodeURIComponent(slug)}/student/auth`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "claim_activate",
          claim_token: claimToken,
          pin: claimPin.trim(),
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setClaimError(json.error || "Could not activate account.");
        return;
      }
      if (typeof window !== "undefined") {
        window.history.replaceState({}, "", studentSelfPath);
      }
      setClaimInfo(null);
      setClaimPin("");
      setClaimPinConfirm("");
      await loadAccount();
    } catch {
      setClaimError("Network error while activating account.");
    } finally {
      setClaimSaving(false);
    }
  };

  const handleClaimWithGoogle = async () => {
    setGoogleLoading(true);
    setClaimError(null);
    try {
      const redirectTo = `${window.location.origin}/auth/callback?mode=student&slug=${encodeURIComponent(
        slug
      )}&claim=${encodeURIComponent(claimToken)}&next=${encodeURIComponent(studentSelfPath)}`;

      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo,
          queryParams: { prompt: "select_account" },
        },
      });
      if (error) {
        setClaimError(error.message || "Google sign-in could not start.");
        setGoogleLoading(false);
      }
    } catch (err: unknown) {
      setClaimError(err instanceof Error ? err.message : "Google sign-in failed.");
      setGoogleLoading(false);
    }
  };

  const handleLinkGoogleInsideAccount = async () => {
    setLinkingGoogle(true);
    setPinMsg(null);
    try {
      const redirectTo = `${window.location.origin}/auth/callback?mode=student_link&slug=${encodeURIComponent(
        slug
      )}&next=${encodeURIComponent(studentSelfPath)}`;

      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo,
          queryParams: { prompt: "select_account" },
        },
      });
      if (error) {
        setPinMsg({ type: "err", text: error.message || "Could not start Google linking." });
        setLinkingGoogle(false);
      }
    } catch {
      setPinMsg({ type: "err", text: "Could not start Google linking." });
      setLinkingGoogle(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setGoogleLoading(true);
    setAuthError(null);
    try {
      const redirectTo = `${window.location.origin}/auth/callback?mode=student&slug=${encodeURIComponent(
        slug
      )}&next=${encodeURIComponent(studentSelfPath)}`;

      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo,
          queryParams: { prompt: "select_account" },
        },
      });
      if (error) {
        setAuthError(error.message || "Google sign-in could not start.");
        setGoogleLoading(false);
      }
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : "Google sign-in failed.");
      setGoogleLoading(false);
    }
  };

  const handlePinLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    const cleanPhone = phone.replace(/\D/g, "").slice(-10);
    if (cleanPhone.length !== 10) {
      setAuthError("Please enter your 10-digit registered mobile number.");
      return;
    }
    if (!/^\d{4,6}$/.test(pin.trim())) {
      setAuthError("PIN must be 4 to 6 numeric digits.");
      return;
    }
    setLoginLoading(true);
    try {
      const res = await fetch(`/api/libraries/${encodeURIComponent(slug)}/student/auth`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "pin_login", phone: cleanPhone, pin: pin.trim() }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setAuthError(json.error || "Invalid mobile number or PIN.");
        return;
      }
      setPin("");
      await loadAccount();
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : "Sign-in failed.");
    } finally {
      setLoginLoading(false);
    }
  };

  const handleSignOut = async () => {
    await fetch(`/api/libraries/${encodeURIComponent(slug)}/student/auth`, { method: "DELETE" });
    setData(null);
    setPin("");
    setReviewMsg(null);
    setPinMsg(null);
    if (typeof window !== "undefined") {
      localStorage.removeItem(`student_phone_${slug}`);
    }
  };

  const handleSavePin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinMsg(null);
    if (!/^\d{4,6}$/.test(newPin.trim())) {
      setPinMsg({ type: "err", text: "PIN must be 4 to 6 numeric digits." });
      return;
    }
    setPinSaving(true);
    try {
      const res = await fetch(`/api/libraries/${encodeURIComponent(slug)}/student`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin: newPin.trim() }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setPinMsg({ type: "err", text: json.error || "Could not update PIN." });
        return;
      }
      setNewPin("");
      setPinMsg({ type: "ok", text: "PIN saved! You can now sign in with Phone + PIN on any device." });
      await loadAccount();
    } catch {
      setPinMsg({ type: "err", text: "Network error while saving PIN." });
    } finally {
      setPinSaving(false);
    }
  };

  const handleSaveReview = async (e: React.FormEvent) => {
    e.preventDefault();
    setReviewMsg(null);
    if (reviewComment.trim().length < 10) {
      setReviewMsg({ type: "err", text: "Please write at least 10 characters about your experience." });
      return;
    }
    setReviewSaving(true);
    try {
      const res = await fetch(`/api/libraries/${encodeURIComponent(slug)}/reviews`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rating,
          title: reviewTitle.trim(),
          comment: reviewComment.trim(),
          display_name: displayName.trim(),
          exam_tag: examTag.trim(),
        }),
      });
      const json = (await res.json()) as { error?: string; review?: StudentReviewRecord };
      if (!res.ok) {
        setReviewMsg({ type: "err", text: json.error || "Could not save review." });
        return;
      }
      setReviewMsg({
        type: "ok",
        text: data?.myReview
          ? "Your verified review has been updated."
          : "Thank you! Your verified review is now live on the library website.",
      });
      if (json.review && data) {
        setData({ ...data, myReview: json.review });
      }
    } catch {
      setReviewMsg({ type: "err", text: "Network error while saving review." });
    } finally {
      setReviewSaving(false);
    }
  };

  const handleDeleteReview = async () => {
    if (!data?.myReview) return;
    setReviewSaving(true);
    setReviewMsg(null);
    try {
      const res = await fetch(
        `/api/libraries/${encodeURIComponent(slug)}/reviews?id=${encodeURIComponent(data.myReview.id)}`,
        { method: "DELETE" }
      );
      if (!res.ok) {
        setReviewMsg({ type: "err", text: "Could not delete review." });
        return;
      }
      setData({ ...data, myReview: null });
      setReviewTitle("");
      setReviewComment("");
      setExamTag("");
      setRating(5);
      setReviewMsg({ type: "ok", text: "Your review was removed." });
    } finally {
      setReviewSaving(false);
    }
  };

  const libraryDisplayName = data?.library.name || publicLib?.name || formatSlugFallback(slug);
  const libraryDisplayCity = data?.library.city || publicLib?.city || null;
  const libraryLogoUrl = data?.library.logo_url ?? publicLib?.logo_url ?? null;

  const qrImage = data?.member
    ? `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(
        `KAROPADHAI-PASS:${data.library.slug}:${data.member.student_id}`
      )}`
    : "";

  if (checking) {
    return (
      <div className="min-h-screen bg-background text-foreground flex items-center justify-center p-4">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-3 border-rose-500 border-t-transparent rounded-full animate-spin" />
          <p className="text-xs font-semibold text-text-muted">Loading student portal…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      {/* Sticky Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-panel-border bg-background/85 backdrop-blur-xl">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href={siteHref}
              className="flex items-center gap-2.5 min-w-0 group"
              title="Back to library website"
            >
              <LibraryLogo
                slug={slug}
                logoUrl={libraryLogoUrl}
                name={libraryDisplayName}
                size="sm"
              />
              <div className="min-w-0">
                <div className="text-sm font-black tracking-tight text-foreground truncate group-hover:text-rose-600 dark:group-hover:text-rose-400 transition">
                  {libraryDisplayName}
                </div>
                <div className="text-[11px] text-text-muted truncate flex items-center gap-1.5">
                  <span>← Library Website</span>
                  {libraryDisplayCity && <span>• {libraryDisplayCity}</span>}
                </div>
              </div>
            </Link>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <span className="hidden sm:inline-flex text-[10px] font-extrabold uppercase tracking-[0.14em] px-2.5 py-1 rounded-full bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
              Student Portal
            </span>
            <ThemeToggle />
            {data ? (
              <button
                type="button"
                onClick={handleSignOut}
                className="px-3.5 py-1.5 rounded-full border border-panel-border bg-card-bg hover:border-rose-500/40 text-xs font-bold text-foreground hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer transition"
              >
                Sign Out
              </button>
            ) : (
              <Link
                href={joinHref}
                className="px-3.5 py-1.5 rounded-full bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition"
              >
                New Admission
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-10">
        {/* ─── WHATSAPP CLAIM LINK ACTIVATION VIEW ─── */}
        {!data && claimToken && (
          <div className="max-w-md mx-auto bg-card-bg border border-panel-border rounded-3xl p-6 sm:p-8 shadow-sm space-y-5">
            {claimInfo ? (
              <>
                <div className="text-center space-y-2">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300 text-[10px] font-extrabold uppercase tracking-[0.12em]">
                    Verified via WhatsApp Link
                  </span>
                  <h1 className="text-2xl font-black tracking-tight text-foreground">
                    Welcome, {claimInfo.firstName}!
                  </h1>
                  <p className="text-xs sm:text-sm text-text-muted leading-relaxed">
                    Activate your <strong className="text-foreground">{claimInfo.libraryName}</strong> account
                    (ID #{String(claimInfo.student_id).padStart(4, "0")} • {claimInfo.maskedPhone}) by setting your personal 4–6 digit PIN.
                  </p>
                </div>

                {claimError && (
                  <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-700 dark:text-rose-300 text-xs">
                    {claimError}
                  </div>
                )}

                <form onSubmit={handleClaimActivate} className="space-y-3.5">
                  <div>
                    <label htmlFor="claim_pin" className="block text-xs font-bold text-text-muted mb-1.5">
                      Create 4–6 Digit PIN
                    </label>
                    <input
                      id="claim_pin"
                      type="password"
                      inputMode="numeric"
                      maxLength={6}
                      placeholder="••••"
                      value={claimPin}
                      onChange={(e) => setClaimPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      required
                      className="w-full bg-background border border-panel-border rounded-xl px-4 py-3 text-sm font-mono tracking-[0.3em] text-center text-foreground focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                  <div>
                    <label htmlFor="claim_pin_confirm" className="block text-xs font-bold text-text-muted mb-1.5">
                      Confirm PIN
                    </label>
                    <input
                      id="claim_pin_confirm"
                      type="password"
                      inputMode="numeric"
                      maxLength={6}
                      placeholder="••••"
                      value={claimPinConfirm}
                      onChange={(e) => setClaimPinConfirm(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      required
                      className="w-full bg-background border border-panel-border rounded-xl px-4 py-3 text-sm font-mono tracking-[0.3em] text-center text-foreground focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={claimSaving}
                    className="w-full py-3.5 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm transition cursor-pointer disabled:opacity-60"
                  >
                    {claimSaving ? "Activating Account..." : "Set PIN & Open My Account →"}
                  </button>
                </form>

                <div className="relative py-1 text-center text-xs text-text-muted">
                  <span className="bg-card-bg px-2.5 relative z-10">or link Gmail immediately</span>
                  <div className="absolute inset-x-0 top-1/2 border-t border-panel-border" />
                </div>

                <button
                  type="button"
                  onClick={handleClaimWithGoogle}
                  disabled={googleLoading}
                  className="w-full py-3 px-4 rounded-full border border-panel-border bg-background hover:border-foreground/25 text-foreground font-bold text-xs transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" />
                    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                  </svg>
                  <span>{googleLoading ? "Opening Google..." : "Link Google Account Instead"}</span>
                </button>
              </>
            ) : (
              <div className="text-center space-y-3">
                <h1 className="text-lg font-black text-foreground">Activation Link Unavailable</h1>
                <p className="text-xs text-rose-600 dark:text-rose-400 leading-relaxed">
                  {claimError || "This link has expired or already been used."}
                </p>
                <Link
                  href={studentSelfPath}
                  className="inline-block px-5 py-2.5 rounded-full bg-foreground text-background text-xs font-bold"
                >
                  Go to Student Sign-In
                </Link>
              </div>
            )}
          </div>
        )}

        {/* ─── UNAUTHENTICATED SIGN-IN VIEW (2-Column Editorial Layout) ─── */}
        {!data && !claimToken && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
            {/* Left: Library Context & Benefits */}
            <div className="lg:col-span-5 space-y-5">
              <div className="bg-card-bg border border-panel-border rounded-3xl p-6 shadow-sm space-y-5">
                <div className="flex items-center gap-3.5">
                  <LibraryLogo
                    slug={slug}
                    logoUrl={libraryLogoUrl}
                    name={libraryDisplayName}
                    size="lg"
                  />
                  <div className="min-w-0">
                    <span className="inline-block text-[10px] font-extrabold uppercase tracking-[0.14em] text-rose-600 dark:text-rose-400">
                      Member Access
                    </span>
                    <h1 className="text-xl sm:text-2xl font-black tracking-tight text-foreground truncate">
                      {libraryDisplayName}
                    </h1>
                    {libraryDisplayCity && (
                      <p className="text-xs text-text-muted truncate">{libraryDisplayCity}</p>
                    )}
                  </div>
                </div>

                <p className="text-sm text-text-muted leading-relaxed">
                  Sign in to access your digital library pass, check your allocated seat &amp; shift validity, download fee receipts, and share a verified review.
                </p>

                <ul className="space-y-2.5 pt-2 border-t border-panel-border text-xs text-text-details">
                  <li className="flex items-center gap-2.5">
                    <span className="w-6 h-6 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold shrink-0">
                      ✓
                    </span>
                    <span>Digital Seat Pass &amp; QR for instant desk verification</span>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <span className="w-6 h-6 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold shrink-0">
                      ✓
                    </span>
                    <span>Complete fee receipt history with 1-tap print</span>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <span className="w-6 h-6 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold shrink-0">
                      ✓
                    </span>
                    <span>Verified student reviews &amp; owner replies</span>
                  </li>
                </ul>

                <div className="pt-3 border-t border-panel-border flex flex-wrap items-center justify-between gap-2 text-xs">
                  <Link
                    href={joinHref}
                    className="font-bold text-rose-600 dark:text-rose-400 hover:underline"
                  >
                    New student? Apply via QR →
                  </Link>
                  <Link
                    href="https://www.karopadhai.com/student"
                    className="text-text-muted hover:text-foreground transition"
                  >
                    Switch library
                  </Link>
                </div>
              </div>
            </div>

            {/* Right: Focused Sign-In Card */}
            <div className="lg:col-span-7">
              <div className="bg-card-bg border border-panel-border rounded-3xl p-6 sm:p-8 shadow-sm space-y-6">
                <div>
                  <h2 className="text-xl font-black tracking-tight text-foreground">
                    Sign in to your account
                  </h2>
                  <p className="text-xs sm:text-sm text-text-muted mt-1">
                    Use your registered mobile number + PIN, or continue with a linked Gmail account.
                  </p>
                </div>

                {authError && (
                  <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/25 text-rose-700 dark:text-rose-300 text-xs leading-relaxed">
                    {authError}
                  </div>
                )}

                {/* Method Tabs */}
                <div className="grid grid-cols-2 p-1 rounded-2xl bg-input-bg border border-panel-border text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthTab("pin");
                      setAuthError(null);
                    }}
                    className={`py-2.5 rounded-xl transition cursor-pointer ${
                      authTab === "pin"
                        ? "bg-card-bg text-foreground shadow-sm"
                        : "text-text-muted hover:text-foreground"
                    }`}
                  >
                    Phone + PIN
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthTab("google");
                      setAuthError(null);
                    }}
                    className={`py-2.5 rounded-xl transition cursor-pointer ${
                      authTab === "google"
                        ? "bg-card-bg text-foreground shadow-sm"
                        : "text-text-muted hover:text-foreground"
                    }`}
                  >
                    Google Sign-In
                  </button>
                </div>

                {authTab === "google" ? (
                  <div className="space-y-4">
                    <button
                      type="button"
                      onClick={handleGoogleSignIn}
                      disabled={googleLoading}
                      className="w-full py-3.5 px-4 rounded-full bg-foreground text-background hover:opacity-90 font-bold text-sm transition flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-60"
                    >
                      <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                        <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                        <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                        <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" />
                        <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                      </svg>
                      <span>{googleLoading ? "Redirecting to Google..." : "Continue with Google"}</span>
                    </button>
                    <p className="text-xs text-text-muted leading-relaxed bg-input-bg border border-panel-border rounded-2xl p-3.5">
                      For security, first-time Gmail linking requires the personal activation link sent by your library on WhatsApp (or sign in with Phone + PIN and link Gmail inside your account).
                    </p>
                  </div>
                ) : (
                  <form onSubmit={handlePinLogin} className="space-y-4">
                    <div>
                      <label htmlFor="student_phone" className="block text-xs font-bold text-text-muted mb-1.5">
                        Registered Mobile Number
                      </label>
                      <div className="flex items-center bg-background border border-panel-border rounded-xl overflow-hidden focus-within:ring-2 focus-within:ring-rose-500">
                        <span className="px-3.5 py-3 text-xs font-bold text-text-muted border-r border-panel-border bg-input-bg select-none">
                          +91
                        </span>
                        <input
                          id="student_phone"
                          type="tel"
                          inputMode="numeric"
                          autoComplete="tel"
                          maxLength={10}
                          placeholder="10-digit mobile number"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
                          required
                          className="w-full bg-transparent px-3.5 py-3 text-sm font-mono tracking-wider text-foreground focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="student_pin" className="block text-xs font-bold text-text-muted mb-1.5">
                        Student Portal PIN (4–6 digits)
                      </label>
                      <input
                        id="student_pin"
                        type="password"
                        inputMode="numeric"
                        maxLength={6}
                        placeholder="••••"
                        value={pin}
                        onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
                        required
                        className="w-full bg-background border border-panel-border rounded-xl px-4 py-3 text-sm font-mono tracking-[0.3em] text-foreground focus:outline-none focus:ring-2 focus:ring-rose-500"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={loginLoading}
                      className="w-full py-3.5 rounded-full bg-rose-600 hover:bg-rose-500 text-white font-bold text-sm transition cursor-pointer disabled:opacity-60"
                    >
                      {loginLoading ? "Signing in..." : "Sign In to My Account →"}
                    </button>

                    <p className="text-xs text-text-muted text-center">
                      First time? Ask your library desk for your personal WhatsApp activation link to set your PIN.
                    </p>
                  </form>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ─── AUTHENTICATED STUDENT DASHBOARD (2-Column Organized Workspace) ─── */}
        {data && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
            {/* Left Column: Digital Library Pass + Quick Actions */}
            <aside className="lg:col-span-5 space-y-4 lg:sticky lg:top-24">
              <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-neutral-900 via-neutral-800 to-neutral-950 text-white p-6 shadow-xl border border-neutral-700/80">
                <div className="flex items-center justify-between border-b border-neutral-700/60 pb-3.5 mb-4">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <LibraryLogo
                      slug={data.library.slug}
                      logoUrl={data.library.logo_url}
                      name={data.library.name}
                      size="md"
                    />
                    <div className="min-w-0">
                      <h2 className="font-black text-sm tracking-tight text-white truncate">
                        {data.library.name}
                      </h2>
                      <p className="text-[10px] text-neutral-400 uppercase tracking-wider truncate">
                        {data.library.city || "India"}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`text-[10px] font-bold px-2.5 py-1 rounded-full border shrink-0 ${
                      data.status === "active"
                        ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/30"
                        : data.status === "expiring_soon"
                        ? "bg-amber-500/20 text-amber-300 border-amber-500/30"
                        : "bg-rose-500/20 text-rose-300 border-rose-500/30"
                    }`}
                  >
                    {data.status === "active"
                      ? "ACTIVE"
                      : data.status === "expiring_soon"
                      ? `${data.daysRemaining}D LEFT`
                      : data.status === "pending_verification"
                      ? "PENDING"
                      : "EXPIRED"}
                  </span>
                </div>

                <div className="flex items-start justify-between gap-4 mb-5">
                  <div className="min-w-0">
                    <div className="text-[10px] uppercase font-bold text-neutral-400 tracking-wider">
                      Digital Member Pass
                    </div>
                    <h1 className="text-xl font-black text-white mt-0.5 truncate">
                      {data.member.name}
                    </h1>
                    <div className="text-xs text-neutral-300 font-mono mt-1">
                      ID #{String(data.member.student_id).padStart(4, "0")}
                      {data.member.phone ? ` • +91 ${data.member.phone}` : ""}
                    </div>
                    {data.member.email && (
                      <div className="text-[11px] text-neutral-400 truncate mt-0.5">
                        {data.member.email}
                      </div>
                    )}
                  </div>
                  {qrImage && (
                    <div className="p-1.5 bg-white rounded-xl shrink-0">
                      <img
                        src={qrImage}
                        alt="Student Pass QR"
                        width={68}
                        height={68}
                        className="w-[68px] h-[68px] rounded-lg"
                      />
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3 p-3.5 rounded-2xl bg-white/5 border border-white/10">
                  <div>
                    <div className="text-[10px] uppercase font-bold text-neutral-400">Allocated Seat</div>
                    <div className="text-lg font-black text-rose-400 mt-0.5 tabular-nums">
                      {data.activeSeat ? `Seat #${data.activeSeat.seat_number}` : "Unallocated"}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase font-bold text-neutral-400">Plan &amp; Shift</div>
                    <div className="text-xs sm:text-sm font-bold text-white mt-1 leading-tight">
                      {data.latestReceipt
                        ? getShiftDisplayLabel(
                            data.latestReceipt.shift_type,
                            data.latestReceipt.subscription_type ||
                              (data.latestReceipt.shift_type ? "half_day" : "full_day"),
                            data.settings?.shifts_config || DEFAULT_SHIFTS
                          )
                        : "No active plan"}
                    </div>
                  </div>
                </div>

                {data.latestReceipt && (
                  <div className="mt-4 pt-3 border-t border-neutral-800 flex items-center justify-between text-[11px] text-neutral-400">
                    <span>
                      Valid:{" "}
                      <strong className="text-white font-semibold">
                        {new Date(data.latestReceipt.start_date).toLocaleDateString("en-IN", {
                          day: "numeric",
                          month: "short",
                        })}{" "}
                        –{" "}
                        {new Date(data.latestReceipt.end_date).toLocaleDateString("en-IN", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })}
                      </strong>
                    </span>
                    <span>
                      Paid: <strong className="text-emerald-400">₹{data.latestReceipt.amount_paid ?? 0}</strong>
                    </span>
                  </div>
                )}
              </section>

              {/* Quick Actions */}
              <div className="grid grid-cols-2 gap-2.5">
                {data.latestReceipt && (
                  <Link
                    href={`/receipts/${data.latestReceipt.receipt_no}?slug=${encodeURIComponent(data.library.slug)}`}
                    target="_blank"
                    className="py-3 px-4 rounded-2xl bg-card-bg border border-panel-border hover:border-foreground/25 text-foreground text-xs font-bold text-center transition"
                  >
                    Latest Receipt ↗
                  </Link>
                )}
                <Link
                  href={joinHref}
                  className={`py-3 px-4 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold text-center transition ${
                    data.latestReceipt ? "" : "col-span-2"
                  }`}
                >
                  Renew / Book Seat →
                </Link>
              </div>

              {data.pendingAdmissions.length > 0 && (
                <section className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs space-y-1">
                  <div className="font-extrabold text-amber-800 dark:text-amber-200">
                    Pending Admission Verification
                  </div>
                  <p className="text-text-muted">
                    Payment of ₹{data.pendingAdmissions[0].amount_paid}
                    {data.pendingAdmissions[0].utr_number ? ` (UTR: ${data.pendingAdmissions[0].utr_number})` : ""} is awaiting desk confirmation.
                  </p>
                </section>
              )}
            </aside>

            {/* Right Column: Organized Tabbed Workspace */}
            <div className="lg:col-span-7 space-y-5">
              {/* Summary Strip */}
              <div className="grid grid-cols-3 gap-3">
                <div className="bg-card-bg border border-panel-border rounded-2xl p-4">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-text-muted">
                    Seat
                  </div>
                  <div className="text-lg font-black text-foreground mt-0.5 tabular-nums">
                    {data.activeSeat ? `#${data.activeSeat.seat_number}` : "—"}
                  </div>
                </div>
                <div className="bg-card-bg border border-panel-border rounded-2xl p-4">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-text-muted">
                    Validity
                  </div>
                  <div className="text-lg font-black text-foreground mt-0.5 tabular-nums">
                    {data.daysRemaining > 0 ? `${data.daysRemaining}d left` : "Expired"}
                  </div>
                </div>
                <div className="bg-card-bg border border-panel-border rounded-2xl p-4">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-text-muted">
                    Receipts
                  </div>
                  <div className="text-lg font-black text-foreground mt-0.5 tabular-nums">
                    {data.receipts.length}
                  </div>
                </div>
              </div>

              {/* Section Navigation Tabs */}
              <div
                role="tablist"
                aria-label="Student portal sections"
                className="flex flex-wrap items-center gap-1.5 p-1 rounded-2xl bg-card-bg border border-panel-border"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "ai_hub"}
                  onClick={() => setActiveTab("ai_hub")}
                  className={`flex-1 min-w-[110px] py-2.5 px-3 rounded-xl text-xs font-bold transition cursor-pointer ${
                    activeTab === "ai_hub"
                      ? "bg-foreground text-background shadow-sm"
                      : "text-text-muted hover:text-foreground"
                  }`}
                >
                  AI Study Hub
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "receipts"}
                  onClick={() => setActiveTab("receipts")}
                  className={`flex-1 min-w-[90px] py-2.5 px-3 rounded-xl text-xs font-bold transition cursor-pointer ${
                    activeTab === "receipts"
                      ? "bg-foreground text-background shadow-sm"
                      : "text-text-muted hover:text-foreground"
                  }`}
                >
                  Receipts ({data.receipts.length})
                </button>
                {data.reviewsAvailable && (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === "review"}
                    onClick={() => setActiveTab("review")}
                    className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-bold transition cursor-pointer ${
                      activeTab === "review"
                        ? "bg-foreground text-background shadow-sm"
                        : "text-text-muted hover:text-foreground"
                    }`}
                  >
                    {data.myReview ? "My Review ★" : "Write Review"}
                  </button>
                )}
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "security"}
                  onClick={() => setActiveTab("security")}
                  className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-bold transition cursor-pointer ${
                    activeTab === "security"
                      ? "bg-foreground text-background shadow-sm"
                      : "text-text-muted hover:text-foreground"
                  }`}
                >
                  PIN &amp; Gmail
                </button>
              </div>

              {/* Tab 0: AI Study Hub */}
              {activeTab === "ai_hub" && (
                <StudentAiStudyHub
                  slug={data.library.slug}
                  studentId={data.member.student_id}
                  initialExamTag={data.myReview?.exam_tag}
                />
              )}

              {/* Tab 1: Receipt History */}
              {activeTab === "receipts" && (
                <section className="bg-card-bg border border-panel-border rounded-3xl p-5 sm:p-6 shadow-sm space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-black text-base text-foreground">Receipt History</h3>
                      <p className="text-xs text-text-muted mt-0.5">
                        Your verified fee payments and printable digital receipts.
                      </p>
                    </div>
                  </div>

                  {data.receipts.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-panel-border p-8 text-center text-xs text-text-muted">
                      No fee receipts recorded yet.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {data.receipts.slice(0, 15).map((r) => (
                        <div
                          key={r.id}
                          className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-input-bg border border-panel-border text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-foreground truncate">
                              Receipt #{r.receipt_no}
                              {r.seat_number ? ` • Seat #${r.seat_number}` : ""}
                            </div>
                            <div className="text-[11px] text-text-muted mt-0.5">
                              {new Date(r.start_date).toLocaleDateString("en-IN", {
                                day: "numeric",
                                month: "short",
                                year: "numeric",
                              })}{" "}
                              –{" "}
                              {new Date(r.end_date).toLocaleDateString("en-IN", {
                                day: "numeric",
                                month: "short",
                                year: "numeric",
                              })}
                            </div>
                          </div>
                          <div className="flex items-center gap-3 shrink-0">
                            <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                              ₹{r.amount_paid ?? 0}
                            </span>
                            <Link
                              href={`/receipts/${r.receipt_no}?slug=${encodeURIComponent(data.library.slug)}`}
                              target="_blank"
                              className="px-3 py-1.5 rounded-xl bg-card-bg border border-panel-border hover:border-foreground/25 font-bold text-[11px] text-foreground transition"
                            >
                              Print ↗
                            </Link>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              )}

              {/* Tab 2: Verified Review */}
              {activeTab === "review" && data.reviewsAvailable && (
                <section
                  id="review"
                  className="bg-card-bg border border-panel-border rounded-3xl p-5 sm:p-6 shadow-sm space-y-4"
                >
                  <div>
                    <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.14em] text-emerald-700 dark:text-emerald-400">
                      Verified Student Feedback
                    </span>
                    <h3 className="text-lg font-black tracking-tight text-foreground mt-0.5">
                      {data.myReview ? "Edit Your Review" : `Rate ${data.library.name}`}
                    </h3>
                    <p className="text-xs text-text-muted mt-0.5">
                      Your review appears publicly on {data.library.name}&apos;s website. Only your display name is shown—never your phone or email.
                    </p>
                  </div>

                  {data.myReview?.owner_reply && (
                    <div className="rounded-2xl bg-input-bg border border-panel-border p-3.5 text-xs space-y-1">
                      <div className="font-extrabold text-foreground">Owner&apos;s Reply</div>
                      <p className="text-text-muted leading-relaxed">{data.myReview.owner_reply}</p>
                    </div>
                  )}

                  {reviewMsg && (
                    <div
                      className={`p-3 rounded-xl text-xs font-semibold ${
                        reviewMsg.type === "ok"
                          ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25"
                          : "bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/25"
                      }`}
                    >
                      {reviewMsg.text}
                    </div>
                  )}

                  <form onSubmit={handleSaveReview} className="space-y-3.5">
                    <div>
                      <span className="block text-xs font-bold text-text-muted mb-1.5">Your Rating</span>
                      <div className="flex items-center gap-1.5" role="radiogroup" aria-label="Star rating">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <button
                            key={star}
                            type="button"
                            onClick={() => setRating(star)}
                            aria-label={`${star} star${star > 1 ? "s" : ""}`}
                            aria-pressed={rating === star}
                            className={`w-10 h-10 rounded-xl border text-lg transition cursor-pointer ${
                              star <= rating
                                ? "bg-amber-400/20 border-amber-400/50 text-amber-500"
                                : "bg-background border-panel-border text-text-muted"
                            }`}
                          >
                            ★
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="review_display_name" className="block text-xs font-bold text-text-muted mb-1">
                          Public Display Name
                        </label>
                        <input
                          id="review_display_name"
                          type="text"
                          maxLength={50}
                          value={displayName}
                          onChange={(e) => setDisplayName(e.target.value)}
                          placeholder={data.member.default_display_name}
                          className="w-full bg-background border border-panel-border rounded-xl px-3.5 py-2.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-rose-500"
                        />
                      </div>
                      <div>
                        <label htmlFor="review_exam_tag" className="block text-xs font-bold text-text-muted mb-1">
                          Preparing For (Optional)
                        </label>
                        <input
                          id="review_exam_tag"
                          type="text"
                          maxLength={40}
                          value={examTag}
                          onChange={(e) => setExamTag(e.target.value)}
                          placeholder="e.g. UPSC, NEET, CA"
                          className="w-full bg-background border border-panel-border rounded-xl px-3.5 py-2.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-rose-500"
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="review_title" className="block text-xs font-bold text-text-muted mb-1">
                        Short Headline (Optional)
                      </label>
                      <input
                        id="review_title"
                        type="text"
                        maxLength={80}
                        value={reviewTitle}
                        onChange={(e) => setReviewTitle(e.target.value)}
                        placeholder="e.g. Peaceful hall with strong Wi-Fi"
                        className="w-full bg-background border border-panel-border rounded-xl px-3.5 py-2.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-rose-500"
                      />
                    </div>

                    <div>
                      <label htmlFor="review_comment" className="block text-xs font-bold text-text-muted mb-1">
                        Your Feedback (10–800 chars)
                      </label>
                      <textarea
                        id="review_comment"
                        rows={3}
                        maxLength={800}
                        value={reviewComment}
                        onChange={(e) => setReviewComment(e.target.value)}
                        placeholder="Share what you like about the seating, cleanliness, silence, AC, Wi-Fi, or staff..."
                        required
                        className="w-full bg-background border border-panel-border rounded-xl px-3.5 py-2.5 text-xs text-foreground leading-relaxed focus:outline-none focus:ring-2 focus:ring-rose-500"
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="submit"
                        disabled={reviewSaving}
                        className="px-5 py-2.5 rounded-full bg-foreground text-background text-xs font-bold hover:opacity-90 transition cursor-pointer disabled:opacity-60"
                      >
                        {reviewSaving ? "Saving..." : data.myReview ? "Update Review" : "Post Verified Review"}
                      </button>
                      {data.myReview && (
                        <button
                          type="button"
                          disabled={reviewSaving}
                          onClick={handleDeleteReview}
                          className="px-4 py-2.5 rounded-full border border-panel-border text-xs font-bold text-text-muted hover:text-rose-600 transition cursor-pointer"
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  </form>
                </section>
              )}

              {/* Tab 3: PIN & Gmail Security */}
              {activeTab === "security" && (
                <section className="bg-card-bg border border-panel-border rounded-3xl p-5 sm:p-6 shadow-sm space-y-5">
                  {!data.member.email && (
                    <div className="p-4 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <div className="font-extrabold text-xs text-foreground">
                          Link Your Gmail for 1-Tap Login (Optional)
                        </div>
                        <p className="text-xs text-text-muted mt-0.5">
                          Connect your Google account now so you won&apos;t need to type your PIN next time.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleLinkGoogleInsideAccount}
                        disabled={linkingGoogle}
                        className="px-4 py-2 rounded-full bg-foreground text-background text-xs font-bold whitespace-nowrap cursor-pointer disabled:opacity-60"
                      >
                        {linkingGoogle ? "Opening..." : "Link Google"}
                      </button>
                    </div>
                  )}

                  <div>
                    <h3 className="font-black text-base text-foreground">
                      {data.member.has_pin ? "Change Quick-Login PIN" : "Set Quick-Login PIN"}
                    </h3>
                    <p className="text-xs text-text-muted mt-0.5">
                      {data.member.email
                        ? `Gmail linked: ${data.member.email}. You can also set a 4–6 digit PIN for Phone + PIN sign-in.`
                        : "Set or update a 4–6 digit PIN for signing in with your mobile number."}
                    </p>
                  </div>

                  {pinMsg && (
                    <div
                      className={`p-3 rounded-xl text-xs font-semibold ${
                        pinMsg.type === "ok"
                          ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                          : "bg-rose-500/10 text-rose-700 dark:text-rose-300"
                      }`}
                    >
                      {pinMsg.text}
                    </div>
                  )}

                  <form onSubmit={handleSavePin} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={6}
                      placeholder="Enter new 4–6 digit PIN"
                      value={newPin}
                      onChange={(e) => setNewPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      className="flex-1 bg-background border border-panel-border rounded-xl px-3.5 py-2.5 text-xs font-mono tracking-widest text-foreground focus:outline-none focus:ring-2 focus:ring-rose-500"
                    />
                    <button
                      type="submit"
                      disabled={pinSaving}
                      className="px-5 py-2.5 rounded-xl bg-foreground text-background text-xs font-bold cursor-pointer disabled:opacity-60 whitespace-nowrap"
                    >
                      {pinSaving ? "Saving..." : "Save PIN"}
                    </button>
                  </form>
                </section>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default function StudentPortalPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = use(params);

  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-background text-foreground flex items-center justify-center p-4">
          <div className="w-8 h-8 border-3 border-rose-500 border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <StudentPortalContent slug={slug} />
    </Suspense>
  );
}
