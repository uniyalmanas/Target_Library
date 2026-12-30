"use client";

import { useCallback, useEffect, useState, use, Suspense } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  Award,
  BookOpen,
  BrainCircuit,
  CheckCircle2,
  GraduationCap,
  LogOut,
  QrCode,
  Receipt,
  ShieldCheck,
  Sparkles,
  Star,
  Target,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import LibraryLogo from "@/lib/LibraryLogo";
import ThemeToggle from "@/lib/ThemeToggle";
import StudentAiStudyHub from "@/components/StudentAiStudyHub";
import UpcomingCoursesSection from "@/components/UpcomingCoursesSection";
import { AiMentorSvg, ExamTargetSvg, LearningHeroSvg, QuizCardSvg } from "@/components/LearningIllustrations";
import { getShiftDisplayLabel } from "@/lib/shifts";
import { DEFAULT_SHIFTS } from "@/lib/tenant";
import { generateUpiIntentUrl, generateUpiQrCodeUrl } from "@/lib/upi";
import type { ShiftConfig, SectionConfig } from "@/lib/types";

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
    upi_id?: string | null;
    upi_name?: string | null;
  };
  settings?: {
    shifts_config?: ShiftConfig[];
    sections_config?: SectionConfig[];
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
  const [showRenewModal, setShowRenewModal] = useState(false);
  const [renewUtr, setRenewUtr] = useState("");
  const [renewSubmitting, setRenewSubmitting] = useState(false);
  const [renewError, setRenewError] = useState<string | null>(null);
  const [renewSuccess, setRenewSuccess] = useState(false);
  const [authTab, setAuthTab] = useState<"pin" | "google">("pin");
  const [navSection, setNavSection] = useState<
    "ai_hub" | "courses" | "library_pass" | "review" | "security"
  >("ai_hub");
  const [hubSubTab, setHubSubTab] = useState<"quiz" | "tutor" | "timer" | "progress">("quiz");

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
  const firstName = data?.member.name?.split(" ")[0] || "Scholar";

  const qrImage = data?.member
    ? `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(
        `KAROPADHAI-PASS:${data.library.slug}:${data.member.student_id}`
      )}`
    : "";

  if (checking) {
    return (
      <div className="min-h-screen bg-background text-foreground flex items-center justify-center p-4">
        <div className="flex flex-col items-center gap-3">
          <div className="w-9 h-9 border-3 border-[#1a73e8] border-t-transparent rounded-full animate-spin" />
          <p className="text-xs font-semibold text-text-muted">Opening KaroPadhai Learn…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      {/* Sleek Floating App Bar */}
      <header className="sticky top-0 z-30 border-b border-panel-border bg-background/80 backdrop-blur-2xl">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <Link href={siteHref} className="flex items-center gap-2.5 min-w-0 group">
            <div className="w-9 h-9 rounded-2xl bg-[#1a73e8] text-white flex items-center justify-center shadow-sm shrink-0">
              <GraduationCap className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-black tracking-tight text-foreground truncate flex items-center gap-1.5">
                <span>KaroPadhai Learn</span>
                <span className="hidden sm:inline-block text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#1a73e8]/12 text-[#1a73e8] dark:text-blue-300">
                  AI EXAM HUB
                </span>
              </div>
              <div className="text-[11px] text-text-muted truncate">
                {libraryDisplayName}
                {libraryDisplayCity ? ` • ${libraryDisplayCity}` : ""}
              </div>
            </div>
          </Link>

          <div className="flex items-center gap-2.5 shrink-0">
            <Link
              href={siteHref}
              className="hidden md:inline-flex text-xs font-semibold text-text-muted hover:text-foreground transition px-2.5 py-1.5"
            >
              Library Website
            </Link>
            <ThemeToggle />
            {data ? (
              <button
                type="button"
                onClick={handleSignOut}
                className="px-3.5 py-1.5 rounded-full border border-panel-border bg-card-bg hover:border-rose-500/40 text-xs font-bold text-foreground hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer transition inline-flex items-center gap-1.5"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            ) : (
              <Link
                href={joinHref}
                className="px-4 py-1.5 rounded-full bg-[#1a73e8] hover:bg-[#1557b0] text-white text-xs font-bold transition shadow-xs"
              >
                Join Library
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 w-full">
        {/* ─── WHATSAPP CLAIM LINK ACTIVATION VIEW ─── */}
        {!data && claimToken && (
          <div className="max-w-md mx-auto px-4 py-10">
            <div className="bg-card-bg border border-panel-border rounded-[28px] p-6 sm:p-8 shadow-lg space-y-5">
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
                      Activate your <strong className="text-foreground">{claimInfo.libraryName}</strong> learning account
                      (ID #{String(claimInfo.student_id).padStart(4, "0")} • {claimInfo.maskedPhone}) by setting a 4–6 digit PIN.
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
                        className="w-full bg-background border border-panel-border rounded-xl px-4 py-3 text-sm font-mono tracking-[0.3em] text-center text-foreground focus:outline-none focus:ring-2 focus:ring-[#1a73e8]"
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
                        className="w-full bg-background border border-panel-border rounded-xl px-4 py-3 text-sm font-mono tracking-[0.3em] text-center text-foreground focus:outline-none focus:ring-2 focus:ring-[#1a73e8]"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={claimSaving}
                      className="w-full py-3.5 rounded-full bg-[#1a73e8] hover:bg-[#1557b0] text-white font-bold text-sm transition cursor-pointer disabled:opacity-60"
                    >
                      {claimSaving ? "Activating Account..." : "Set PIN & Start Learning →"}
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
                    className="inline-block px-5 py-2.5 rounded-full bg-[#1a73e8] text-white text-xs font-bold"
                  >
                    Go to Student Sign-In
                  </Link>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ─── UNAUTHENTICATED FULL-BLEED CINEMATIC LEARNING HERO + SIGN-IN ─── */}
        {!data && !claimToken && (
          <div className="space-y-12 pb-16">
            <section className="relative overflow-hidden border-b border-panel-border">
              <img
                src="/images/learn-hero-bg.jpg"
                alt="Modern competitive exam study desk"
                className="absolute inset-0 w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-slate-950/92 via-slate-950/78 to-slate-950/45" />

              <div className="relative z-10 max-w-6xl mx-auto px-5 sm:px-8 py-12 sm:py-20 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
                {/* Left Editorial Hero */}
                <div className="lg:col-span-7 text-white space-y-5">
                  <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/12 backdrop-blur-md border border-white/20 text-xs font-bold text-amber-300">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>KaroPadhai Learn • Built for {libraryDisplayName} Aspirants</span>
                  </div>

                  <h1
                    className="font-black tracking-[-0.03em] leading-[1.06] text-white"
                    style={{ fontSize: "clamp(2.1rem, 4.4vw, 3.5rem)" }}
                  >
                    All the Best for Your Exam — Learn Smarter Every Day
                  </h1>

                  <p className="text-sm sm:text-base text-slate-200 leading-relaxed max-w-xl">
                    Every focused hour at your desk counts. Practice exam-level AI quizzes, clear tough concepts 24×7 with your AI Mentor, and get early access to structured UPSC, SSC, NEET, JEE &amp; CA courses launching soon.
                  </p>

                  <div className="flex flex-wrap gap-2.5 pt-1">
                    <span className="px-3.5 py-2 rounded-2xl bg-white/10 backdrop-blur-md border border-white/15 text-xs font-semibold text-white inline-flex items-center gap-1.5">
                      <Target className="w-3.5 h-3.5 text-blue-400" />
                      UPSC • SSC • NEET • JEE • CA
                    </span>
                    <span className="px-3.5 py-2 rounded-2xl bg-white/10 backdrop-blur-md border border-white/15 text-xs font-semibold text-white inline-flex items-center gap-1.5">
                      <BrainCircuit className="w-3.5 h-3.5 text-emerald-400" />
                      24×7 AI Doubt Solver
                    </span>
                    <span className="px-3.5 py-2 rounded-2xl bg-white/10 backdrop-blur-md border border-white/15 text-xs font-semibold text-white inline-flex items-center gap-1.5">
                      <BookOpen className="w-3.5 h-3.5 text-amber-300" />
                      Courses Coming Soon
                    </span>
                  </div>

                  <div className="pt-2 flex flex-wrap items-center gap-4 text-xs text-slate-300">
                    <Link href={joinHref} className="font-bold text-white hover:underline">
                      New student? Join {libraryDisplayName} →
                    </Link>
                    <Link href="https://www.karopadhai.com/student" className="hover:text-white transition">
                      Switch library
                    </Link>
                  </div>
                </div>

                {/* Right Elevated Glass Sign-In Card */}
                <div className="lg:col-span-5">
                  <div className="bg-card-bg/95 backdrop-blur-xl border border-panel-border rounded-3xl p-7 sm:p-8 shadow-2xl space-y-6">
                    <div className="flex items-center gap-3">
                      <LibraryLogo
                        slug={slug}
                        logoUrl={libraryLogoUrl}
                        name={libraryDisplayName}
                        size="md"
                      />
                      <div>
                        <h2 className="text-lg font-black tracking-tight text-foreground">
                          Student Learning Sign-In
                        </h2>
                        <p className="text-xs text-text-muted">
                          Free for {libraryDisplayName} scholars — unlock AI Study Hub
                        </p>
                      </div>
                    </div>

                    {authError && (
                      <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/25 text-rose-700 dark:text-rose-300 text-xs leading-relaxed">
                        {authError}
                      </div>
                    )}

                    <div className="grid grid-cols-2 p-1.5 rounded-xl bg-input-bg border border-panel-border text-xs font-bold gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setAuthTab("pin");
                          setAuthError(null);
                        }}
                        className={`py-2.5 rounded-lg transition cursor-pointer ${
                          authTab === "pin"
                            ? "bg-[#1a73e8] text-white shadow-sm"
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
                        className={`py-2.5 rounded-lg transition cursor-pointer ${
                          authTab === "google"
                            ? "bg-[#1a73e8] text-white shadow-sm"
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
                          className="w-full py-3.5 px-4 rounded-full border border-panel-border bg-background hover:border-[#1a73e8]/50 text-foreground font-bold text-sm transition flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-60 shadow-xs"
                        >
                          <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                            <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                            <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                            <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" />
                            <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                          </svg>
                          <span>{googleLoading ? "Redirecting to Google..." : "Continue with Google"}</span>
                        </button>
                        <p className="text-[11px] text-text-muted leading-relaxed bg-input-bg border border-panel-border rounded-2xl p-3">
                          First-time Gmail linking uses the personal WhatsApp activation link from your library desk (or sign in with Phone + PIN and link Gmail inside).
                        </p>
                      </div>
                    ) : (
                      <form onSubmit={handlePinLogin} className="space-y-3.5">
                        <div>
                          <label htmlFor="student_phone" className="block text-xs font-bold text-text-muted mb-1">
                            Registered Mobile Number
                          </label>
                          <div className="flex items-center bg-background border border-panel-border rounded-xl overflow-hidden focus-within:ring-2 focus-within:ring-[#1a73e8]">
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
                          <label htmlFor="student_pin" className="block text-xs font-bold text-text-muted mb-1">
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
                            className="w-full bg-background border border-panel-border rounded-xl px-4 py-3 text-sm font-mono tracking-[0.3em] text-foreground focus:outline-none focus:ring-2 focus:ring-[#1a73e8]"
                          />
                        </div>

                        <button
                          type="submit"
                          disabled={loginLoading}
                          className="w-full py-3.5 rounded-full bg-[#1a73e8] hover:bg-[#1557b0] text-white font-bold text-sm transition cursor-pointer disabled:opacity-60"
                        >
                          {loginLoading ? "Signing in..." : "Sign In & Start Studying →"}
                        </button>

                        <p className="text-[11px] text-text-muted text-center">
                          New here? Request your 1-tap WhatsApp activation link from the library desk.
                        </p>
                      </form>
                    )}
                  </div>
                </div>
              </div>
            </section>

            {/* Below-the-fold Interactive SVG Bento Showcase */}
            <section className="max-w-6xl mx-auto px-5 sm:px-8 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div>
                  <span className="text-xs font-extrabold uppercase tracking-[0.14em] text-[#1a73e8] dark:text-blue-400">
                    Interactive Learning Tools
                  </span>
                  <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-foreground mt-1">
                    Everything you need to crack your exam
                  </h2>
                </div>
                <p className="text-xs sm:text-sm text-text-muted max-w-md">
                  Sign in above with your library phone + PIN or Google account to launch these interactive tools.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6 sm:gap-7">
                <div className="group rounded-3xl border border-panel-border bg-card-bg p-7 shadow-sm hover:shadow-lg hover:-translate-y-1 transition-all duration-200 flex flex-col justify-between gap-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="w-11 h-11 rounded-2xl bg-blue-500/12 text-[#1a73e8] flex items-center justify-center shrink-0">
                      <Target className="w-5 h-5" />
                    </div>
                    <QuizCardSvg className="w-24 h-20 group-hover:scale-105 transition-transform duration-200" />
                  </div>
                  <div className="space-y-1.5">
                    <h3 className="font-black text-lg text-foreground">AI Practice Quizzes</h3>
                    <p className="text-xs sm:text-sm text-text-muted leading-relaxed">
                      Topic-wise &amp; PYQ-style MCQs with instant accuracy scores, weak-topic detection, and clear explanations.
                    </p>
                  </div>
                </div>

                <div className="group rounded-3xl border border-panel-border bg-card-bg p-7 shadow-sm hover:shadow-lg hover:-translate-y-1 transition-all duration-200 flex flex-col justify-between gap-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="w-11 h-11 rounded-2xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                      <BrainCircuit className="w-5 h-5" />
                    </div>
                    <AiMentorSvg className="w-24 h-20 group-hover:scale-105 transition-transform duration-200" />
                  </div>
                  <div className="space-y-1.5">
                    <h3 className="font-black text-lg text-foreground">24×7 AI Doubt Mentor</h3>
                    <p className="text-xs sm:text-sm text-text-muted leading-relaxed">
                      Ask doubts in English or Hinglish—get step-by-step concepts, memory tricks, and 5-point revision capsules.
                    </p>
                  </div>
                </div>

                <div className="group relative overflow-hidden rounded-3xl border border-white/10 text-white p-7 shadow-md hover:shadow-xl hover:-translate-y-1 transition-all duration-200 flex flex-col justify-between min-h-[210px]">
                  <img
                    src="/images/courses-hero-bg.jpg"
                    alt="Upcoming competitive exam courses"
                    className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/92 via-slate-950/70 to-slate-950/40" />
                  <div className="relative z-10 flex items-start justify-between">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-1 rounded-lg bg-amber-400/20 border border-amber-300/35 text-amber-300">
                      Coming Soon
                    </span>
                    <ExamTargetSvg className="w-20 h-16 group-hover:scale-105 transition-transform duration-200" />
                  </div>
                  <div className="relative z-10 space-y-1.5 pt-3">
                    <h3 className="font-black text-lg text-white">Structured Exam Courses</h3>
                    <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                      Full video lectures, revision sheets &amp; test series for UPSC, SSC, NEET, JEE &amp; CA—launching soon!
                    </p>
                  </div>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* ─── AUTHENTICATED LEARNING WORKSPACE (FULL-BLEED HERO + SLIGHTLY ROUNDED TABS) ─── */}
        {data && (
          <div className="max-w-6xl mx-auto px-5 sm:px-8 py-8 sm:py-10 space-y-8">
            {/* Full-Bleed Image-Backed Good-Luck Hero Banner */}
            <section className="relative overflow-hidden rounded-3xl border border-white/10 shadow-xl">
              <img
                src="/images/learn-hero-bg.jpg"
                alt="Study workspace background"
                className="absolute inset-0 w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-slate-950/94 via-slate-950/82 to-slate-950/55" />

              <div className="relative z-10 p-7 sm:p-10 flex flex-col lg:flex-row lg:items-center justify-between gap-8 text-white">
                <div className="space-y-3 max-w-2xl">
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 backdrop-blur-md border border-emerald-400/30 text-emerald-300 text-[11px] font-bold">
                    <Award className="w-3.5 h-3.5" />
                    <span>All the Best for Your Upcoming Exam, {firstName}!</span>
                  </div>
                  <h1 className="text-2xl sm:text-4xl font-black tracking-tight leading-tight">
                    Stay consistent, {firstName} — your dream rank is built one session at a time.
                  </h1>
                  <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                    Practice daily with AI-generated MCQs, solve doubts in seconds, and stay tuned—we are bringing full structured courses for you very soon.
                  </p>

                  <div className="flex flex-wrap items-center gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setNavSection("ai_hub");
                        setHubSubTab("quiz");
                      }}
                      className="px-4 py-2.5 rounded-full bg-[#1a73e8] hover:bg-[#1557b0] text-white text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5 shadow-md"
                    >
                      <Target className="w-3.5 h-3.5" />
                      <span>Start AI Quiz</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setNavSection("ai_hub");
                        setHubSubTab("tutor");
                      }}
                      className="px-4 py-2.5 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/25 text-white text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <BrainCircuit className="w-3.5 h-3.5 text-blue-300" />
                      <span>Ask AI Mentor</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setNavSection("courses")}
                      className="px-4 py-2.5 rounded-full bg-amber-400/20 hover:bg-amber-400/30 backdrop-blur-md border border-amber-300/35 text-amber-200 text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>Upcoming Courses</span>
                    </button>
                  </div>
                </div>

                {/* Floating Glass Seat & Library Status Card */}
                <div className="lg:w-72 rounded-3xl bg-white/10 backdrop-blur-xl border border-white/20 p-5 space-y-3 shrink-0">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                      {data.library.name}
                    </span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        data.status === "active"
                          ? "bg-emerald-500/25 text-emerald-200"
                          : "bg-amber-500/25 text-amber-200"
                      }`}
                    >
                      {data.status === "active" ? "ACTIVE" : `${data.daysRemaining}D`}
                    </span>
                  </div>
                  <div className="text-2xl font-black text-white tabular-nums">
                    {(() => {
                      if (!data.activeSeat) return "Unallocated";
                      const num = data.activeSeat.seat_number;
                      const hall = (data.settings?.sections_config || []).find(
                        (s) => num >= s.from_seat && num <= s.to_seat
                      );
                      const disp = hall?.restart_numbering ? num - hall.from_seat + 1 : num;
                      return hall ? `${hall.name} • #${disp}` : `Seat #${disp}`;
                    })()}
                  </div>
                  <button
                    type="button"
                    onClick={() => setNavSection("library_pass")}
                    className="w-full py-2 px-3 rounded-full bg-white text-slate-950 hover:bg-slate-100 text-xs font-bold transition cursor-pointer"
                  >
                    Open QR Pass &amp; Receipts →
                  </button>
                </div>
              </div>
            </section>

            {/* Slightly-Rounded Top Tab Navigation Bar */}
            <nav
              aria-label="Learning workspace navigation"
              className="bg-card-bg border border-panel-border rounded-2xl p-2 flex items-center gap-2 overflow-x-auto shadow-xs"
            >
              {[
                { id: "ai_hub" as const, label: "AI Study Hub", icon: Sparkles },
                { id: "courses" as const, label: "Courses (Coming Soon)", icon: BookOpen },
                { id: "library_pass" as const, label: "My Seat Pass & Receipts", icon: QrCode },
                ...(data.reviewsAvailable
                  ? [{ id: "review" as const, label: data.myReview ? "My Review" : "Library Review", icon: Star }]
                  : []),
                { id: "security" as const, label: "PIN & Account", icon: ShieldCheck },
              ].map((item) => {
                const Icon = item.icon;
                const active = navSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setNavSection(item.id)}
                    className={`flex-1 min-w-fit flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                      active
                        ? "bg-[#1a73e8] text-white shadow-sm"
                        : "text-text-muted hover:text-foreground hover:bg-input-bg"
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>

            {/* Interactive SVG Quick-Launch Strip (when on AI Study Hub) */}
            {navSection === "ai_hub" && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
                <button
                  type="button"
                  onClick={() => setHubSubTab("quiz")}
                  className="group text-left bg-card-bg border border-panel-border hover:border-[#1a73e8]/50 rounded-2xl p-5 shadow-xs hover:shadow-md transition-all flex items-center justify-between gap-4 cursor-pointer"
                >
                  <div className="space-y-1">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#1a73e8]">
                      Practice Mode
                    </span>
                    <div className="text-sm font-black text-foreground">AI Mock Quiz</div>
                    <div className="text-xs text-text-muted">Test weak topics now</div>
                  </div>
                  <QuizCardSvg className="w-20 h-16 shrink-0 group-hover:scale-105 transition-transform" />
                </button>

                <button
                  type="button"
                  onClick={() => setHubSubTab("tutor")}
                  className="group text-left bg-card-bg border border-panel-border hover:border-emerald-500/50 rounded-2xl p-5 shadow-xs hover:shadow-md transition-all flex items-center justify-between gap-4 cursor-pointer"
                >
                  <div className="space-y-1">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                      Instant Help
                    </span>
                    <div className="text-sm font-black text-foreground">AI Doubt Mentor</div>
                    <div className="text-xs text-text-muted">Tricks &amp; 5-pt notes</div>
                  </div>
                  <AiMentorSvg className="w-20 h-16 shrink-0 group-hover:scale-105 transition-transform" />
                </button>

                <button
                  type="button"
                  onClick={() => setNavSection("courses")}
                  className="group text-left bg-card-bg border border-panel-border hover:border-amber-500/50 rounded-2xl p-5 shadow-xs hover:shadow-md transition-all flex items-center justify-between gap-4 cursor-pointer"
                >
                  <div className="space-y-1">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                      Launching Soon
                    </span>
                    <div className="text-sm font-black text-foreground">Exam Courses</div>
                    <div className="text-xs text-text-muted">Join early waitlist</div>
                  </div>
                  <LearningHeroSvg className="w-20 h-16 shrink-0 group-hover:scale-105 transition-transform" />
                </button>
              </div>
            )}

            {/* Main Content Canvas */}
            <div className="space-y-8">
              {navSection === "ai_hub" && (
                <StudentAiStudyHub
                  slug={data.library.slug}
                  studentId={data.member.student_id}
                  initialExamTag={data.myReview?.exam_tag}
                  requestedTab={hubSubTab}
                />
              )}

              {navSection === "courses" && (
                <UpcomingCoursesSection
                  slug={data.library.slug}
                  studentId={data.member.student_id}
                  onStartQuiz={() => {
                    setNavSection("ai_hub");
                    setHubSubTab("quiz");
                  }}
                />
              )}

              {navSection === "library_pass" && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  <div className="lg:col-span-5 space-y-4">
                    {/* Digital Library Pass */}
                    <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-slate-800 to-slate-950 text-white p-6 shadow-xl border border-slate-700/80">
                      <div className="flex items-center justify-between border-b border-slate-700/60 pb-3.5 mb-4">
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
                            <p className="text-[10px] text-slate-400 uppercase tracking-wider truncate">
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
                          <div className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                            Digital Member Pass
                          </div>
                          <h2 className="text-xl font-black text-white mt-0.5 truncate">
                            {data.member.name}
                          </h2>
                          <div className="text-xs text-slate-300 font-mono mt-1">
                            ID #{String(data.member.student_id).padStart(4, "0")}
                            {data.member.phone ? ` • +91 ${data.member.phone}` : ""}
                          </div>
                          {data.member.email && (
                            <div className="text-[11px] text-slate-400 truncate mt-0.5">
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
                          <div className="text-[10px] uppercase font-bold text-slate-400">Allocated Seat</div>
                          <div className="text-lg font-black text-blue-400 mt-0.5 tabular-nums">
                            {(() => {
                              if (!data.activeSeat) return "Unallocated";
                              const num = data.activeSeat.seat_number;
                              const hall = (data.settings?.sections_config || []).find(
                                (s) => num >= s.from_seat && num <= s.to_seat
                              );
                              const disp = hall?.restart_numbering ? num - hall.from_seat + 1 : num;
                              return hall ? `${hall.name} • Seat #${disp}` : `Seat #${disp}`;
                            })()}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] uppercase font-bold text-slate-400">Plan &amp; Shift</div>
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
                        <div className="mt-4 pt-3 border-t border-slate-800 flex items-center justify-between text-[11px] text-slate-400">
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

                    <div className="grid grid-cols-2 gap-2.5">
                      {data.latestReceipt && (
                        <Link
                          href={`/receipts/${data.latestReceipt.receipt_no}?slug=${encodeURIComponent(data.library.slug)}&view=student`}
                          target="_blank"
                          className="py-3 px-4 rounded-2xl bg-card-bg border border-panel-border hover:border-[#1a73e8]/40 text-foreground text-xs font-bold text-center transition"
                        >
                          Latest Receipt ↗
                        </Link>
                      )}
                      {data.latestReceipt ? (
                        <button
                          type="button"
                          onClick={() => {
                            setRenewUtr("");
                            setRenewError(null);
                            setRenewSuccess(false);
                            setShowRenewModal(true);
                          }}
                          className="py-3 px-4 rounded-2xl bg-[#1a73e8] hover:bg-[#1557b0] text-white text-xs font-bold text-center transition cursor-pointer"
                        >
                          Renew My Seat →
                        </button>
                      ) : (
                        <Link
                          href={joinHref}
                          className="col-span-2 py-3 px-4 rounded-2xl bg-[#1a73e8] hover:bg-[#1557b0] text-white text-xs font-bold text-center transition"
                        >
                          Book a Seat →
                        </Link>
                      )}
                    </div>
                  </div>

                  <div className="lg:col-span-7 space-y-4">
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

                    {/* Receipt History */}
                    <section className="bg-card-bg border border-panel-border rounded-3xl p-5 sm:p-6 shadow-sm space-y-4">
                      <div className="flex items-center gap-2">
                        <Receipt className="w-4 h-4 text-[#1a73e8]" />
                        <h3 className="font-black text-base text-foreground">
                          Receipt History ({data.receipts.length})
                        </h3>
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
                                  {r.seat_number
                                    ? (() => {
                                        const hall = (data.settings?.sections_config || []).find(
                                          (s) => r.seat_number! >= s.from_seat && r.seat_number! <= s.to_seat
                                        );
                                        const disp = hall?.restart_numbering
                                          ? r.seat_number! - hall.from_seat + 1
                                          : r.seat_number!;
                                        return hall ? ` • ${hall.name} #${disp}` : ` • Seat #${disp}`;
                                      })()
                                    : ""}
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
                                  href={`/receipts/${r.receipt_no}?slug=${encodeURIComponent(data.library.slug)}&view=student`}
                                  target="_blank"
                                  className="px-3 py-1.5 rounded-xl bg-card-bg border border-panel-border hover:border-[#1a73e8]/40 font-bold text-[11px] text-foreground transition"
                                >
                                  Print ↗
                                </Link>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </section>
                  </div>
                </div>
              )}

              {navSection === "review" && data.reviewsAvailable && (
                <section
                  id="review"
                  className="bg-card-bg border border-panel-border rounded-3xl p-5 sm:p-7 shadow-sm space-y-4 max-w-3xl"
                >
                  <div>
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Verified Student Feedback</span>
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
                          className="w-full bg-background border border-panel-border rounded-xl px-3.5 py-2.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-[#1a73e8]"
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
                          className="w-full bg-background border border-panel-border rounded-xl px-3.5 py-2.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-[#1a73e8]"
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
                        className="w-full bg-background border border-panel-border rounded-xl px-3.5 py-2.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-[#1a73e8]"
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
                        className="w-full bg-background border border-panel-border rounded-xl px-3.5 py-2.5 text-xs text-foreground leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#1a73e8]"
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="submit"
                        disabled={reviewSaving}
                        className="px-5 py-2.5 rounded-full bg-[#1a73e8] hover:bg-[#1557b0] text-white text-xs font-bold transition cursor-pointer disabled:opacity-60"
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

              {navSection === "security" && (
                <section className="bg-card-bg border border-panel-border rounded-3xl p-5 sm:p-7 shadow-sm space-y-5 max-w-3xl">
                  {!data.member.email && (
                    <div className="p-4 rounded-2xl bg-[#1a73e8]/10 border border-[#1a73e8]/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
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
                        className="px-4 py-2 rounded-full bg-[#1a73e8] text-white text-xs font-bold whitespace-nowrap cursor-pointer disabled:opacity-60"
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
                      className="flex-1 bg-background border border-panel-border rounded-xl px-3.5 py-2.5 text-xs font-mono tracking-widest text-foreground focus:outline-none focus:ring-2 focus:ring-[#1a73e8]"
                    />
                    <button
                      type="submit"
                      disabled={pinSaving}
                      className="px-5 py-2.5 rounded-xl bg-[#1a73e8] hover:bg-[#1557b0] text-white text-xs font-bold cursor-pointer disabled:opacity-60 whitespace-nowrap"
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

      {/* In-Portal Seat Renewal Modal (Strictly Renews Current Seat) */}
      {showRenewModal && data?.latestReceipt && (() => {
        const latest = data.latestReceipt;
        const seatNum = data.activeSeat?.seat_number || latest.seat_number || 1;
        const hall = (data.settings?.sections_config || []).find(
          (s) => seatNum >= s.from_seat && seatNum <= s.to_seat
        );
        const dispSeat = hall?.restart_numbering ? seatNum - hall.from_seat + 1 : seatNum;
        const seatLabel = hall ? `${hall.name} • Seat #${dispSeat}` : `Seat #${dispSeat}`;
        const subType =
          latest.subscription_type === "half_day" ? "half_day" : "full_day";
        const planLabel = getShiftDisplayLabel(
          latest.shift_type,
          subType,
          data.settings?.shifts_config || DEFAULT_SHIFTS
        );
        const renewalAmount = Number(latest.amount_paid) || 700;
        const upiId = data.library.upi_id || "";
        const upiName = data.library.upi_name || data.library.name;
        const upiIntentUrl = upiId
          ? generateUpiIntentUrl({
              upiId,
              payeeName: upiName,
              amount: renewalAmount,
              note: `Renew ${seatLabel} - ${data.member.name}`,
              transactionRef: `RNW_${data.member.student_id}`,
            })
          : null;
        const upiQrUrl = upiId
          ? generateUpiQrCodeUrl(
              {
                upiId,
                payeeName: upiName,
                amount: renewalAmount,
                note: `Renew ${seatLabel} - ${data.member.name}`,
                transactionRef: `RNW_${data.member.student_id}`,
              },
              200
            )
          : null;

        const handleRenewSubmit = async (e: React.FormEvent) => {
          e.preventDefault();
          if (!renewUtr.trim()) {
            setRenewError("Please enter your 12-digit UPI UTR / Reference number after paying.");
            return;
          }
          if (!data.member.phone) {
            setRenewError("No mobile number on file. Please ask the library desk to renew.");
            return;
          }
          setRenewSubmitting(true);
          setRenewError(null);
          try {
            const res = await fetch("/api/admission-requests", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                slug: data.library.slug,
                student_name: data.member.name,
                student_phone: data.member.phone,
                subscription_type: subType,
                shift_type: subType === "half_day" ? latest.shift_type : null,
                has_sheet: Boolean(latest.has_sheet),
                amount_paid: renewalAmount,
                payment_mode: "online",
                utr_number: renewUtr.trim(),
                preferred_seat_id: seatNum,
              }),
            });
            const json = await res.json();
            if (!res.ok) throw new Error(json.error || "Failed to submit seat renewal");
            setRenewSuccess(true);
            await loadAccount();
          } catch (err: unknown) {
            setRenewError(err instanceof Error ? err.message : "Failed to submit renewal");
          } finally {
            setRenewSubmitting(false);
          }
        };

        return (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-card-bg border border-panel-border rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-4">
              <div className="flex items-start justify-between border-b border-panel-border pb-3">
                <div>
                  <h2 className="text-base font-black text-foreground">Renew Your Seat</h2>
                  <p className="text-xs text-text-muted mt-0.5">
                    {seatLabel} • {planLabel}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowRenewModal(false)}
                  className="p-1.5 rounded-xl text-text-muted hover:text-foreground hover:bg-neutral-500/10 cursor-pointer text-sm"
                >
                  ✕
                </button>
              </div>

              {renewSuccess ? (
                <div className="space-y-4 text-center py-3">
                  <div className="w-12 h-12 rounded-full bg-emerald-500/15 text-emerald-500 text-2xl flex items-center justify-center mx-auto">
                    ✓
                  </div>
                  <div>
                    <div className="font-black text-foreground text-base">Renewal Submitted!</div>
                    <p className="text-xs text-text-muted mt-1">
                      Your renewal of <strong>₹{renewalAmount}</strong> (UTR: <span className="font-mono">{renewUtr}</span>) for <strong>{seatLabel}</strong> has been sent to the desk for verification.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowRenewModal(false)}
                    className="w-full py-2.5 rounded-xl bg-[#1a73e8] hover:bg-[#1557b0] text-white text-xs font-bold cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              ) : (
                <form onSubmit={handleRenewSubmit} className="space-y-4">
                  <div className="p-3.5 rounded-2xl bg-background border border-panel-border flex items-center justify-between text-xs">
                    <div>
                      <div className="text-text-muted">Renewal Fee</div>
                      <div className="text-xl font-black text-emerald-600 dark:text-emerald-400 font-mono">
                        ₹{renewalAmount}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-text-muted">Seat</div>
                      <div className="font-bold text-foreground">{seatLabel}</div>
                    </div>
                  </div>

                  {upiQrUrl && (
                    <div className="bg-white rounded-2xl p-4 border border-neutral-200 text-center space-y-2">
                      <img src={upiQrUrl} alt="UPI Renewal QR" className="w-40 h-40 mx-auto object-contain" />
                      <div className="text-[11px] font-mono text-neutral-700 font-bold">
                        UPI ID: {upiId}
                      </div>
                      {upiIntentUrl && (
                        <a
                          href={upiIntentUrl}
                          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold transition"
                        >
                          ⚡ Pay ₹{renewalAmount} via UPI App
                        </a>
                      )}
                    </div>
                  )}

                  {renewError && (
                    <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-600 dark:text-rose-400 font-semibold">
                      ⚠️ {renewError}
                    </div>
                  )}

                  <div>
                    <label className="block text-[11px] font-bold text-text-muted uppercase tracking-wider mb-1">
                      UPI UTR / Reference Number *
                    </label>
                    <input
                      type="text"
                      required
                      value={renewUtr}
                      onChange={(e) => setRenewUtr(e.target.value)}
                      placeholder="Enter 12-digit UTR after payment"
                      className="w-full bg-background border border-panel-border rounded-xl px-3.5 py-2.5 text-xs font-mono text-foreground focus:outline-none focus:ring-2 focus:ring-[#1a73e8]"
                    />
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setShowRenewModal(false)}
                      className="px-4 py-2 rounded-xl border border-panel-border text-xs font-semibold text-text-muted cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={renewSubmitting}
                      className="px-5 py-2 rounded-xl bg-[#1a73e8] hover:bg-[#1557b0] text-white text-xs font-extrabold cursor-pointer disabled:opacity-60"
                    >
                      {renewSubmitting ? "Submitting..." : "Submit Renewal"}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        );
      })()}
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
          <div className="w-9 h-9 border-3 border-[#1a73e8] border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <StudentPortalContent slug={slug} />
    </Suspense>
  );
}
