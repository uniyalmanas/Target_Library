"use client";

import { computeEndDate, getTodayIST } from "@/lib/dates";

import { Suspense, useCallback, useEffect, useState, useMemo } from "react";
import useSWR from "swr";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import EditReceiptModal, { EditableReceipt } from "@/lib/EditReceiptModal";
import { downloadCsv } from "@/lib/exportCsv";
import { ShiftConfig } from "@/lib/types";
import { getShiftDisplayLabel, sortShiftsChronologically, getShiftNameWithTiming } from "@/lib/shifts";
import { DEFAULT_SHIFTS } from "@/lib/tenant";
import { fetchLibrarySettingsCached } from "@/lib/clientTenantCache";
import { computeFeeVariance } from "@/lib/feeVariance";
import { receiptAbsoluteUrl } from "@/lib/publicReceiptUrl";

interface DailyPayment {
  receipt_no: number;
  student_id: number;
  student_name: string;
  student_phone: string | null;
  seat_id: number;
  seat_number: number;
  subscription_type: "full_day" | "half_day";
  shift_type: string | null;
  has_sheet: boolean;
  amount_paid: number;
  expected_amount?: number | null;
  fee_note?: string | null;
  payment_mode?: "cash" | "online" | "split";
  cash_amount?: number | null;
  online_amount?: number | null;
  verification_status?: "pending" | "verified" | "flagged";
  verified_at?: string | null;
  verified_by?: string | null;
  verification_note?: string | null;
  start_date: string;
  end_date: string;
  created_at: string;
  payment_time: string;
  is_new_admission: boolean;
}

interface DailySummary {
  total_students: number;
  unique_members: number;
  total_collected: number;
  cash_collected?: number;
  online_collected?: number;
  cash_count?: number;
  online_count?: number;
  new_admissions_count?: number;
  renewals_count?: number;
  with_sheet_count?: number;
  verified_collected?: number;
  pending_verification_collected?: number;
  flagged_collected?: number;
  verified_count?: number;
  pending_verification_count?: number;
  flagged_count?: number;
  full_day_count: number;
  shift_1_count: number;
  shift_2_count: number;
  shift_3_count: number;
}

// getTodayIST imported from @/lib/dates

export function CollectionsContent({ tenantSlug }: { tenantSlug?: string }) {
  const searchParams = useSearchParams();
  const slug = tenantSlug || searchParams.get("slug") || "target-library";

  const [selectedDate, setSelectedDate] = useState<string>(getTodayIST());
  const [loading, setLoading] = useState<boolean>(() => {
    if (typeof window !== "undefined") {
      try {
        const cached = localStorage.getItem(`libraryos_cached_collections_${slug}_${getTodayIST()}`);
        if (cached) return false;
      } catch {}
    }
    return true;
  });
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [lastUpdated, setLastUpdated] = useState<string>("");
  const [summary, setSummary] = useState<DailySummary | null>(() => {
    if (typeof window !== "undefined") {
      try {
        const cached = localStorage.getItem(`libraryos_cached_collections_${slug}_${getTodayIST()}`);
        if (cached) {
          const parsed = JSON.parse(cached);
          if (parsed?.summary) return parsed.summary;
        }
      } catch {}
    }
    return null;
  });
  const [payments, setPayments] = useState<DailyPayment[]>(() => {
    if (typeof window !== "undefined") {
      try {
        const cached = localStorage.getItem(`libraryos_cached_collections_${slug}_${getTodayIST()}`);
        if (cached) {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed?.payments)) return parsed.payments;
        }
      } catch {}
    }
    return [];
  });
  const [libraryName, setLibraryName] = useState<string>("");
  const [shiftsConfig, setShiftsConfig] = useState<ShiftConfig[]>([]);
  const [sectionsConfig, setSectionsConfig] = useState<any[]>([]);
  const [processingOnlineId, setProcessingOnlineId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editingReceipt, setEditingReceipt] = useState<EditableReceipt | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(true);

  // Fetch library details for dynamic branding and shifts
  useEffect(() => {
    fetchLibrarySettingsCached(slug)
      .then((d) => d || ({} as any))
      .then((d) => {
        if (d.library?.name) setLibraryName(d.library.name);
        if (d.settings?.shifts_config && d.settings.shifts_config.length > 0) {
          setShiftsConfig(sortShiftsChronologically(d.settings.shifts_config));
        }
        if (Array.isArray(d.settings?.sections_config)) {
          setSectionsConfig(d.settings.sections_config);
        }
      })
      .catch(() => {});
  }, [slug]);

  // Filters & Sub-tabs
  const [activeTab, setActiveTab] = useState<"ledger" | "verification">("ledger");
  const [verificationFilter, setVerificationFilter] = useState<"pending" | "online" | "verified" | "flagged" | "all">("pending");
  const [verifyingReceiptNo, setVerifyingReceiptNo] = useState<number | null>(null);
  const [verifyFeedback, setVerifyFeedback] = useState<{ type: "error" | "success"; message: string } | null>(null);
  const [flagTargetReceiptNo, setFlagTargetReceiptNo] = useState<number | null>(null);
  const [flagNoteInput, setFlagNoteInput] = useState<string>("UTR / bank credit mismatch");
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | "new" | "renewal">("all");
  const [shiftFilter, setShiftFilter] = useState<string>("all");
  const [modeFilter, setModeFilter] = useState<"all" | "cash" | "online">("all");

  const todayIST = getTodayIST();
  const isToday = selectedDate === todayIST;

  const {
    data: collectionsData,
    error: collectionsError,
    isLoading: swrLoading,
    isValidating: swrValidating,
    mutate: mutateCollections,
  } = useSWR(`/api/collections?date=${selectedDate}&slug=${encodeURIComponent(slug)}`);

  const pendingOnlineRequests: Array<{
    id: string;
    student_name: string;
    student_phone: string;
    subscription_type: "full_day" | "half_day";
    shift_type: string | null;
    has_sheet?: boolean;
    amount_paid: number;
    utr_number?: string | null;
    assigned_seat_id?: number | null;
    created_at: string;
  }> = Array.isArray(collectionsData?.pending_online_requests)
    ? collectionsData.pending_online_requests
    : [];

  // Online / offline listeners
  useEffect(() => {
    if (typeof window === "undefined") return;
    setIsOnline(navigator.onLine);

    const handleOnline = () => {
      setIsOnline(true);
      setRefreshing(true);
      void mutateCollections().finally(() => setRefreshing(false));
    };
    const handleOffline = () => {
      setIsOnline(false);
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [selectedDate, slug, mutateCollections]);

  useEffect(() => {
    if (collectionsData) {
      setSummary(collectionsData.summary);
      setPayments(collectionsData.payments || []);
      setError(null);
      setLastUpdated(
        new Intl.DateTimeFormat("en-IN", {
          timeZone: "Asia/Kolkata",
          hour: "numeric",
          minute: "2-digit",
          second: "2-digit",
          hour12: true,
        }).format(new Date())
      );
      if (typeof window !== "undefined") {
        try {
          localStorage.setItem(
            `libraryos_cached_collections_${slug}_${selectedDate}`,
            JSON.stringify(collectionsData)
          );
        } catch {}
      }
      setLoading(false);
    } else if (collectionsError) {
      let restoredFromCache = false;
      if (typeof window !== "undefined") {
        try {
          const cached = localStorage.getItem(
            `libraryos_cached_collections_${slug}_${selectedDate}`
          );
          if (cached) {
            const parsed = JSON.parse(cached);
            if (parsed && parsed.summary) {
              setSummary(parsed.summary);
              setPayments(parsed.payments || []);
              restoredFromCache = true;
            }
          }
        } catch {}
      }
      if (!restoredFromCache) {
        setError(collectionsError instanceof Error ? collectionsError.message : "Error fetching data");
      }
      setLoading(false);
    } else if (swrLoading) {
      setLoading(true);
    }
    setRefreshing(swrValidating && !swrLoading);
  }, [collectionsData, collectionsError, swrLoading, swrValidating, slug, selectedDate]);

  const fetchCollections = async (_date: string, isManualRefresh = false) => {
    if (isManualRefresh) setRefreshing(true);
    await mutateCollections();
    setRefreshing(false);
  };

  // Date Navigation Helpers
  const handlePrevDay = () => {
    setSelectedDate((prev) => computeEndDate(prev, -1));
  };

  const handleNextDay = () => {
    setSelectedDate((prev) => computeEndDate(prev, 1));
  };

  const handleResetToday = () => {
    setSelectedDate(todayIST);
  };

  const formatSeatDisplay = useCallback(
    (seatNumber: number, shiftType?: string | null, prefix = "#"): string => {
      if (shiftType === "floating" || seatNumber === 9999 || seatNumber === 0) {
        return "Floating";
      }
      const hall = sectionsConfig.find(
        (s) => seatNumber >= s.from_seat && seatNumber <= s.to_seat
      );
      if (hall) {
        const displaySeat = hall.restart_numbering ? seatNumber - hall.from_seat + 1 : seatNumber;
        return `${hall.name.trim()} • ${prefix}${displaySeat}`;
      }
      return `${prefix}${seatNumber}`;
    },
    [sectionsConfig]
  );

  // Filtered Payments
  const filteredPayments = useMemo(() => {
    return payments.filter((p) => {
      // Search
      const q = searchQuery.toLowerCase().trim();
      const seatLabel = formatSeatDisplay(p.seat_number, p.shift_type).toLowerCase();
      const matchesSearch =
        !q ||
        p.student_name.toLowerCase().includes(q) ||
        p.student_id.toString().includes(q) ||
        p.seat_number.toString().includes(q) ||
        seatLabel.includes(q) ||
        (p.student_phone && p.student_phone.includes(q));

      if (!matchesSearch) return false;

      // Type Filter
      if (typeFilter === "new" && !p.is_new_admission) return false;
      if (typeFilter === "renewal" && p.is_new_admission) return false;

      // Shift Filter
      if (shiftFilter !== "all") {
        if (shiftFilter === "full_day") {
          if (p.subscription_type !== "full_day") return false;
        } else {
          if (p.subscription_type === "full_day") return false;
          const matches =
            p.shift_type === shiftFilter ||
            (shiftFilter === "shift_1" && p.shift_type === "morning") ||
            (shiftFilter === "shift_2" && p.shift_type === "evening");
          if (!matches) return false;
        }
      }

      // Payment Mode Filter
      if (modeFilter !== "all") {
        const mode = p.payment_mode || "cash";
        if (modeFilter !== mode) return false;
      }

      return true;
    });
  }, [payments, searchQuery, typeFilter, shiftFilter, modeFilter, formatSeatDisplay]);

  const verificationPayments = useMemo(() => {
    return payments.filter((p) => {
      const status = p.verification_status || "pending";
      if (verificationFilter === "pending") return status === "pending";
      if (verificationFilter === "online") return (p.payment_mode || "cash") === "online";
      if (verificationFilter === "verified") return status === "verified";
      if (verificationFilter === "flagged") return status === "flagged";
      return true;
    });
  }, [payments, verificationFilter]);

  const handleVerifyReceipt = async (
    receiptNo: number,
    status: "pending" | "verified" | "flagged",
    verificationNote?: string
  ) => {
    setVerifyingReceiptNo(receiptNo);
    setVerifyFeedback(null);
    try {
      const res = await fetch("/api/collections", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          slug,
          receipt_no: receiptNo,
          status,
          verification_note: verificationNote,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to update verification status");
      }
      setVerifyFeedback({
        type: "success",
        message: `Receipt #${receiptNo} marked as ${status.toUpperCase()}.`,
      });
      await mutateCollections();
    } catch (err: unknown) {
      setVerifyFeedback({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to verify payment",
      });
    } finally {
      setVerifyingReceiptNo(null);
    }
  };

  // Export CSV
  const handleExportCSV = () => {
    if (!payments.length) {
      alert("No payment records to export for this date.");
      return;
    }
    const headers = [
      "Receipt #",
      "Payment Time",
      "Student ID",
      "Student Name",
      "Phone",
      "Seat #",
      "Subscription Plan",
      "Shift",
      "Desk Sheet Addon",
      "Admission Type",
      "Payment Mode",
      "Amount Paid (₹)",
      "Validity Start",
      "Validity End",
    ];

    const rows: (string | number | boolean | null | undefined)[][] = payments.map((p) => [
      p.receipt_no,
      p.payment_time,
      p.student_id,
      p.student_name,
      p.student_phone ? `="${p.student_phone}"` : "",
      formatSeatDisplay(p.seat_number, p.shift_type, ""),
      p.subscription_type === "full_day" ? "Full Day" : "Half Day",
      getShiftDisplayLabel(p.shift_type, p.subscription_type, shiftsConfig.length > 0 ? shiftsConfig : DEFAULT_SHIFTS),
      p.has_sheet ? "Yes" : "No",
      p.is_new_admission ? "New Admission" : "Renewal",
      p.payment_mode === "online" ? "Online (UPI Soundbox)" : "Cash",
      p.amount_paid,
      p.start_date,
      p.end_date,
    ]);

    // Add totals summary at bottom
    const totalAmount = payments.reduce((sum, p) => sum + p.amount_paid, 0);
    const cashAmount = payments.filter((p) => p.payment_mode !== "online").reduce((sum, p) => sum + p.amount_paid, 0);
    const upiAmount = payments.filter((p) => p.payment_mode === "online").reduce((sum, p) => sum + p.amount_paid, 0);

    rows.push([]);
    rows.push([
      "TOTAL SUMMARY",
      "",
      "",
      `Total Students: ${payments.length}`,
      "",
      "",
      "",
      "",
      "",
      `Cash: ₹${cashAmount}`,
      `UPI: ₹${upiAmount}`,
      totalAmount,
      `Date: ${selectedDate}`,
      libraryName || slug,
    ]);

    const cleanSlug = slug || "library";
    downloadCsv({
      filename: `${cleanSlug}_Collections_${selectedDate}.csv`,
      headers,
      rows,
    });
  };

  const handlePrint = () => {
    window.print();
  };

  // Human readable date
  const displayDateText = (() => {
    try {
      const d = new Date(`${selectedDate}T00:00:00`);
      return new Intl.DateTimeFormat("en-IN", {
        weekday: "short",
        year: "numeric",
        month: "short",
        day: "numeric",
      }).format(d);
    } catch {
      return selectedDate;
    }
  })();

  return (
    <div className="w-full min-w-0 sm:max-w-[96vw] 2xl:max-w-[1750px] mx-auto px-3 sm:px-6 md:px-8 pb-20 pt-4 space-y-6">
      {/* Top Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-panel-border pb-6 print:hidden">
        <div>
          <div className="flex items-center gap-3">
            <span className="text-2xl">💰</span>
            <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight">
              Daily Fee Collections
            </h1>
            {isToday && (
              <span className="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 text-xs px-2.5 py-0.5 rounded-full font-semibold flex items-center gap-1.5 animate-pulse">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                LIVE TODAY
              </span>
            )}
            {!isOnline && (
              <span className="bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30 text-xs px-2.5 py-0.5 rounded-full font-bold flex items-center gap-1.5">
                <span>📡</span>
                OFFLINE CACHE
              </span>
            )}
          </div>
          <p className="text-sm text-text-muted mt-1">
            Real-time ledger of all student fee entries, seat renewals, and new admissions.
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => fetchCollections(selectedDate, true)}
            disabled={refreshing}
            className="flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-xl bg-card-bg border border-panel-border hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-all cursor-pointer disabled:opacity-50"
            title="Refresh list"
          >
            <span className={`inline-block ${refreshing ? "animate-spin" : ""}`}>🔄</span>
            {refreshing ? "Refreshing..." : "Refresh"}
          </button>

          <button
            onClick={handleExportCSV}
            disabled={!payments.length}
            className="flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-xl bg-card-bg border border-panel-border hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-all cursor-pointer disabled:opacity-40"
          >
            📥 Export CSV
          </button>

          <button
            onClick={handlePrint}
            disabled={!payments.length}
            className="flex items-center gap-1.5 text-xs font-semibold px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white shadow-sm transition-all cursor-pointer disabled:opacity-40"
          >
            🖨️ Print Daily Slip
          </button>
        </div>
      </div>

      {/* Date Navigation Bar */}
      <div className="my-6 bg-card-bg/60 backdrop-blur-md border border-panel-border rounded-2xl p-4 flex flex-col md:flex-row items-center justify-between gap-4 print:hidden shadow-sm">
        <div className="flex items-center gap-2 w-full md:w-auto justify-between md:justify-start">
          <button
            onClick={handlePrevDay}
            className="px-3 py-1.5 rounded-xl border border-panel-border bg-card-bg hover:bg-neutral-100 dark:hover:bg-neutral-800 text-xs font-medium transition cursor-pointer"
          >
            ← Prev Day
          </button>

          <input
            type="date"
            value={selectedDate}
            onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
            className="bg-card-bg border border-panel-border text-sm font-semibold rounded-xl px-3 py-1.5 text-text-main focus:outline-none focus:ring-2 focus:ring-rose-500"
          />

          <button
            onClick={handleNextDay}
            className="px-3 py-1.5 rounded-xl border border-panel-border bg-card-bg hover:bg-neutral-100 dark:hover:bg-neutral-800 text-xs font-medium transition cursor-pointer"
          >
            Next Day →
          </button>

          {!isToday && (
            <button
              onClick={handleResetToday}
              className="px-3 py-1.5 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 text-xs font-bold hover:bg-rose-500/20 transition cursor-pointer"
            >
              Back to Today
            </button>
          )}
        </div>

        <div className="flex items-center gap-3 text-xs text-text-muted">
          <span className="font-semibold text-text-main text-sm">{displayDateText}</span>
          {lastUpdated && (
            <span className="hidden sm:inline text-neutral-400">
              • Synced at {lastUpdated}
            </span>
          )}
        </div>
      </div>

      {/* Print-Only Header */}
      <div className="hidden print:block mb-6 border-b pb-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-black tracking-wider">THE TARGET LIBRARY</h1>
            <p className="text-xs text-neutral-600">Daily Cash Collections & Fee Register</p>
          </div>
          <div className="text-right">
            <p className="font-bold text-sm">Date: {displayDateText}</p>
            <p className="text-xs text-neutral-600">Printed: {new Date().toLocaleTimeString()}</p>
          </div>
        </div>
      </div>

      {/* Sub-Tab Switcher: Daily Ledger vs Fee Verification */}
      <div className="flex items-center gap-2 mb-6 print:hidden border-b border-panel-border pb-3">
        <button
          onClick={() => setActiveTab("ledger")}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer flex items-center gap-2 ${
            activeTab === "ledger"
              ? "bg-rose-600 text-white shadow-sm"
              : "bg-card-bg border border-panel-border text-text-muted hover:text-text-main"
          }`}
        >
          <span>📋</span>
          <span>Daily Ledger</span>
          <span className="px-1.5 py-0.5 rounded-md bg-black/15 text-[10px]">
            {payments.length}
          </span>
        </button>

        <button
          onClick={() => setActiveTab("verification")}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer flex items-center gap-2 ${
            activeTab === "verification"
              ? "bg-emerald-600 text-white shadow-sm"
              : "bg-card-bg border border-panel-border text-text-muted hover:text-text-main"
          }`}
        >
          <span>✅</span>
          <span>Fee Verification</span>
          {((summary?.pending_verification_count ?? 0) + pendingOnlineRequests.length) > 0 && (
            <span
              className={`px-1.5 py-0.5 rounded-md text-[10px] font-black ${
                activeTab === "verification"
                  ? "bg-white/20 text-white"
                  : "bg-amber-500/15 text-amber-600 dark:text-amber-400"
              }`}
            >
              {(summary?.pending_verification_count ?? 0) + pendingOnlineRequests.length} pending
            </span>
          )}
        </button>
      </div>

      {activeTab === "verification" ? (
        <div className="space-y-6 print:hidden">
          {/* Verification Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-card-bg border border-emerald-500/20 bg-emerald-500/5 rounded-2xl p-4 shadow-sm">
              <div className="text-xs font-medium text-emerald-600 dark:text-emerald-400 uppercase tracking-wider flex items-center justify-between">
                <span>Verified Received</span>
                <span>✓</span>
              </div>
              <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1">
                ₹{(summary?.verified_collected || 0).toLocaleString("en-IN")}
              </div>
              <div className="text-[11px] text-emerald-600/80 dark:text-emerald-400/80 mt-1">
                {summary?.verified_count || 0} receipts verified
              </div>
            </div>

            <div className="bg-card-bg border border-amber-500/20 bg-amber-500/5 rounded-2xl p-4 shadow-sm">
              <div className="text-xs font-medium text-amber-600 dark:text-amber-400 uppercase tracking-wider flex items-center justify-between">
                <span>Pending Verification</span>
                <span>⏳</span>
              </div>
              <div className="text-2xl font-black text-amber-600 dark:text-amber-400 mt-1">
                ₹{(summary?.pending_verification_collected || 0).toLocaleString("en-IN")}
              </div>
              <div className="text-[11px] text-amber-600/80 dark:text-amber-400/80 mt-1">
                {summary?.pending_verification_count || 0} awaiting staff check
              </div>
            </div>

            <div className="bg-card-bg border border-rose-500/20 bg-rose-500/5 rounded-2xl p-4 shadow-sm">
              <div className="text-xs font-medium text-rose-600 dark:text-rose-400 uppercase tracking-wider flex items-center justify-between">
                <span>Flagged Mismatch</span>
                <span>⚠</span>
              </div>
              <div className="text-2xl font-black text-rose-600 dark:text-rose-400 mt-1">
                ₹{(summary?.flagged_collected || 0).toLocaleString("en-IN")}
              </div>
              <div className="text-[11px] text-rose-600/80 dark:text-rose-400/80 mt-1">
                {summary?.flagged_count || 0} flagged for follow-up
              </div>
            </div>
          </div>

          {verifyFeedback && (
            <div
              className={`rounded-xl px-4 py-3 text-xs font-semibold border ${
                verifyFeedback.type === "error"
                  ? "bg-rose-500/10 border-rose-500/30 text-rose-600 dark:text-rose-400"
                  : "bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400"
              }`}
            >
              {verifyFeedback.message}
            </div>
          )}

          {/* Pending Online Bookings & Seat Renewals Queue */}
          {pendingOnlineRequests.length > 0 && (
            <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <h3 className="text-sm font-black text-amber-800 dark:text-amber-300 flex items-center gap-2">
                    <span>📱</span> Online Bookings &amp; Seat Renewals Awaiting Verification ({pendingOnlineRequests.length})
                  </h3>
                  <p className="text-xs text-text-muted mt-0.5">
                    Verify the UPI UTR on your soundbox/bank app before approving and issuing the receipt.
                  </p>
                </div>
                <Link
                  href={`/l/${encodeURIComponent(slug)}`}
                  className="text-xs font-bold text-amber-700 dark:text-amber-300 hover:underline"
                >
                  Open Front Desk →
                </Link>
              </div>

              <div className="space-y-2">
                {pendingOnlineRequests.map((reqItem) => {
                  const hall = reqItem.assigned_seat_id
                    ? sectionsConfig.find(
                        (s: any) =>
                          reqItem.assigned_seat_id! >= s.from_seat &&
                          reqItem.assigned_seat_id! <= s.to_seat
                      )
                    : null;
                  const dispSeat =
                    reqItem.assigned_seat_id && hall?.restart_numbering
                      ? reqItem.assigned_seat_id - hall.from_seat + 1
                      : reqItem.assigned_seat_id;
                  const seatText = reqItem.assigned_seat_id
                    ? hall
                      ? `${hall.name} • Seat #${dispSeat}`
                      : `Seat #${dispSeat}`
                    : "Seat not pre-selected";

                  const handleOnlineDecision = async (decision: "approved" | "rejected") => {
                    if (decision === "approved" && !reqItem.assigned_seat_id) {
                      setVerifyFeedback({
                        type: "error",
                        message: "No seat pre-selected — please approve from the Front Desk.",
                      });
                      return;
                    }
                    setProcessingOnlineId(reqItem.id);
                    setVerifyFeedback(null);
                    try {
                      const res = await fetch("/api/admission-requests", {
                        method: "PUT",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          id: reqItem.id,
                          status: decision,
                          seat_id: reqItem.assigned_seat_id,
                          slug,
                        }),
                      });
                      const json = await res.json();
                      if (!res.ok) throw new Error(json.error || "Action failed");
                      setVerifyFeedback({
                        type: "success",
                        message:
                          decision === "approved"
                            ? `Verified & approved ${reqItem.student_name} (${seatText}) — Receipt #${json.receipt_no} issued.`
                            : `Rejected online request from ${reqItem.student_name}.`,
                      });
                      await mutateCollections();
                    } catch (err: unknown) {
                      setVerifyFeedback({
                        type: "error",
                        message: err instanceof Error ? err.message : "Failed to process request",
                      });
                    } finally {
                      setProcessingOnlineId(null);
                    }
                  };

                  return (
                    <div
                      key={reqItem.id}
                      className="bg-card-bg border border-panel-border rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-black text-foreground text-sm">{reqItem.student_name}</span>
                          <span className="font-mono text-text-muted">📞 {reqItem.student_phone}</span>
                          <span className="px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-bold text-[10px]">
                            {seatText}
                          </span>
                        </div>
                        <div className="text-[11px] text-text-muted flex items-center gap-3 flex-wrap">
                          <span>
                            Amount: <strong className="text-emerald-600 dark:text-emerald-400 font-mono">₹{reqItem.amount_paid}</strong>
                          </span>
                          <span>
                            UTR: <strong className="font-mono text-foreground">{reqItem.utr_number || "Not provided"}</strong>
                          </span>
                          <span>{new Date(reqItem.created_at).toLocaleString("en-IN")}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {reqItem.assigned_seat_id ? (
                          <button
                            type="button"
                            disabled={processingOnlineId === reqItem.id}
                            onClick={() => handleOnlineDecision("approved")}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] cursor-pointer disabled:opacity-50"
                          >
                            {processingOnlineId === reqItem.id ? "..." : "✓ Verify & Approve"}
                          </button>
                        ) : (
                          <Link
                            href={`/l/${encodeURIComponent(slug)}`}
                            className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-bold text-[11px]"
                          >
                            Assign Seat on Desk →
                          </Link>
                        )}
                        <button
                          type="button"
                          disabled={processingOnlineId === reqItem.id}
                          onClick={() => handleOnlineDecision("rejected")}
                          className="px-2.5 py-1.5 rounded-lg border border-panel-border hover:bg-rose-500/10 hover:text-rose-600 text-text-muted font-bold text-[11px] cursor-pointer disabled:opacity-50"
                        >
                          ✕ Reject
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Verification Filter Pills + 1-Click Bulk Verify */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: "pending", label: `⏳ Pending (${summary?.pending_verification_count || 0})` },
                  { id: "online", label: `📱 Online / UPI (${summary?.online_count || 0})` },
                  { id: "verified", label: `✓ Verified (${summary?.verified_count || 0})` },
                  { id: "flagged", label: `⚠ Flagged (${summary?.flagged_count || 0})` },
                  { id: "all", label: `All (${payments.length})` },
                ] as const
              ).map((pill) => (
                <button
                  key={pill.id}
                  onClick={() => setVerificationFilter(pill.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                    verificationFilter === pill.id
                      ? "bg-text-main text-background border-text-main"
                      : "bg-card-bg border-panel-border text-text-muted hover:text-text-main"
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>

            {(summary?.pending_verification_count || 0) > 0 && (
              <button
                type="button"
                disabled={verifyingReceiptNo !== null}
                onClick={async () => {
                  const pendingIds = payments
                    .filter((p) => (p.verification_status || "pending") === "pending")
                    .map((p) => p.receipt_no);
                  if (pendingIds.length === 0) return;
                  if (
                    !confirm(
                      `Mark all ${pendingIds.length} pending receipt(s) for this day as Official Verified?`
                    )
                  ) {
                    return;
                  }
                  setVerifyingReceiptNo(-1);
                  setVerifyFeedback(null);
                  try {
                    const res = await fetch("/api/collections", {
                      method: "PATCH",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        slug,
                        receipt_nos: pendingIds,
                        status: "verified",
                      }),
                    });
                    const json = await res.json();
                    if (!res.ok) throw new Error(json.error || "Bulk verification failed");
                    setVerifyFeedback({
                      type: "success",
                      message: `✓ Verified ${json.updated_count || pendingIds.length} receipts — now included in Official Earnings.`,
                    });
                    await mutateCollections();
                  } catch (err: unknown) {
                    setVerifyFeedback({
                      type: "error",
                      message: err instanceof Error ? err.message : "Failed to verify all",
                    });
                  } finally {
                    setVerifyingReceiptNo(null);
                  }
                }}
                className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold shadow-xs transition cursor-pointer disabled:opacity-50"
              >
                {verifyingReceiptNo === -1
                  ? "Verifying..."
                  : `✓ Verify All Pending (${summary?.pending_verification_count || 0})`}
              </button>
            )}
          </div>

          {/* Verification Table */}
          <div className="bg-card-bg border border-panel-border rounded-2xl overflow-hidden shadow-sm">
            {verificationPayments.length === 0 ? (
              <div className="p-10 text-center text-sm text-text-muted">
                No payments match this verification filter on {displayDateText}.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-panel-border bg-neutral-500/5 text-text-muted uppercase tracking-wider text-[10px]">
                      <th className="py-3 px-4">Receipt & Time</th>
                      <th className="py-3 px-4">Student</th>
                      <th className="py-3 px-4">Seat</th>
                      <th className="py-3 px-4">Mode</th>
                      <th className="py-3 px-4">Amount</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Verify Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-panel-border">
                    {verificationPayments.map((p) => {
                      const status = p.verification_status || "pending";
                      const isBusy = verifyingReceiptNo === p.receipt_no;
                      return (
                        <tr key={p.receipt_no} className="hover:bg-neutral-500/5 transition">
                          <td className="py-3 px-4 font-mono font-semibold text-text-main">
                            #{p.receipt_no}
                            <div className="text-[10px] text-text-muted font-sans font-normal">
                              {p.payment_time || "—"}
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-semibold text-text-main">{p.student_name}</div>
                            {p.student_phone && (
                              <div className="text-[10px] text-text-muted">{p.student_phone}</div>
                            )}
                          </td>
                          <td className="py-3 px-4 font-semibold whitespace-nowrap">
                            {formatSeatDisplay(p.seat_number, p.shift_type)}
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                p.payment_mode === "split"
                                  ? "bg-purple-500/15 text-purple-600 dark:text-purple-400"
                                  : p.payment_mode === "online"
                                  ? "bg-indigo-500/15 text-indigo-600 dark:text-indigo-400"
                                  : "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                              }`}
                            >
                              {p.payment_mode === "split"
                                ? `🔀 Split (₹${p.cash_amount ?? 0} + ₹${p.online_amount ?? 0})`
                                : p.payment_mode === "online"
                                ? "📱 Online"
                                : "💵 Cash"}
                            </span>
                          </td>
                          <td className="py-3 px-4 font-extrabold text-text-main">
                            ₹{p.amount_paid.toLocaleString("en-IN")}
                          </td>
                          <td className="py-3 px-4">
                            {status === "verified" && (
                              <div>
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                                  ✓ Verified
                                </span>
                                {p.verified_by && (
                                  <div className="text-[10px] text-text-muted mt-0.5">
                                    by {p.verified_by}
                                  </div>
                                )}
                              </div>
                            )}
                            {status === "flagged" && (
                              <div>
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/15 text-rose-600 dark:text-rose-400">
                                  ⚠ Flagged
                                </span>
                                {p.verification_note && (
                                  <div className="text-[10px] text-rose-500 mt-0.5">
                                    {p.verification_note}
                                  </div>
                                )}
                              </div>
                            )}
                            {status === "pending" && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-600 dark:text-amber-400">
                                ⏳ Pending
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              {status !== "verified" && (
                                <button
                                  onClick={() => handleVerifyReceipt(p.receipt_no, "verified")}
                                  disabled={isBusy}
                                  className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold transition cursor-pointer disabled:opacity-50"
                                >
                                  {isBusy ? "..." : "✓ Verify"}
                                </button>
                              )}
                              {status !== "flagged" && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setFlagTargetReceiptNo(p.receipt_no);
                                    setFlagNoteInput("UTR / bank credit mismatch");
                                  }}
                                  disabled={isBusy}
                                  className="px-2.5 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/20 text-[11px] font-bold transition cursor-pointer disabled:opacity-50"
                                >
                                  ⚠ Flag
                                </button>
                              )}
                              {status !== "pending" && (
                                <button
                                  onClick={() => handleVerifyReceipt(p.receipt_no, "pending")}
                                  disabled={isBusy}
                                  className="px-2 py-1 rounded-lg bg-card-bg border border-panel-border text-text-muted hover:text-text-main text-[11px] font-semibold transition cursor-pointer disabled:opacity-50"
                                >
                                  ↺ Reset
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : (
        <>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5 mb-6">
        {/* Total Collected */}
        <div className="bg-card-bg border border-panel-border rounded-2xl p-4 shadow-sm relative overflow-hidden">
          <div className="text-xs font-medium text-text-muted uppercase tracking-wider">
            Total Fees
          </div>
          <div className="text-2xl sm:text-3xl font-black text-text-main mt-1 tracking-tight">
            ₹{(summary?.total_collected || 0).toLocaleString("en-IN")}
          </div>
          <div className="text-[11px] text-text-muted mt-1 flex items-center gap-1">
            <span>{summary?.total_students || 0} receipts</span>
            {summary?.with_sheet_count ? (
              <span className="text-amber-600 dark:text-amber-400">
                • {summary.with_sheet_count} sheet
              </span>
            ) : null}
          </div>
        </div>

        {/* Cash in Hand */}
        <div className="bg-card-bg border border-emerald-500/20 bg-emerald-500/5 rounded-2xl p-4 shadow-sm relative overflow-hidden">
          <div className="text-xs font-medium text-emerald-600 dark:text-emerald-400 uppercase tracking-wider flex items-center justify-between">
            <span>Cash in Hand</span>
            <span>💵</span>
          </div>
          <div className="text-2xl sm:text-3xl font-black text-emerald-600 dark:text-emerald-400 mt-1 tracking-tight">
            ₹{(summary?.cash_collected || 0).toLocaleString("en-IN")}
          </div>
          <div className="text-[11px] text-emerald-600/70 dark:text-emerald-400/70 mt-1">
            {summary?.cash_count || 0} cash {summary?.cash_count === 1 ? "payment" : "payments"}
          </div>
        </div>

        {/* Online / UPI */}
        <div className="bg-card-bg border border-indigo-500/20 bg-indigo-500/5 rounded-2xl p-4 shadow-sm relative overflow-hidden">
          <div className="text-xs font-medium text-indigo-600 dark:text-indigo-400 uppercase tracking-wider flex items-center justify-between">
            <span>Online / UPI</span>
            <span>📱</span>
          </div>
          <div className="text-2xl sm:text-3xl font-black text-indigo-600 dark:text-indigo-400 mt-1 tracking-tight">
            ₹{(summary?.online_collected || 0).toLocaleString("en-IN")}
          </div>
          <div className="text-[11px] text-indigo-600/70 dark:text-indigo-400/70 mt-1">
            {summary?.online_count || 0} online {summary?.online_count === 1 ? "payment" : "payments"}
          </div>
        </div>

        {/* Total Students */}
        <div className="bg-card-bg border border-panel-border rounded-2xl p-4 shadow-sm">
          <div className="text-xs font-medium text-text-muted uppercase tracking-wider">
            Students Paid
          </div>
          <div className="text-2xl sm:text-3xl font-black text-text-main mt-1 tracking-tight">
            {summary?.total_students || 0}
          </div>
          <div className="text-[11px] text-text-muted mt-1">
            {summary?.unique_members || 0} unique students
          </div>
        </div>

        {/* New Admissions */}
        <div className="bg-card-bg border border-panel-border rounded-2xl p-4 shadow-sm">
          <div className="text-xs font-medium text-text-muted uppercase tracking-wider flex items-center justify-between">
            <span>New Admission</span>
            <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
          </div>
          <div className="text-2xl sm:text-3xl font-black text-emerald-600 dark:text-emerald-400 mt-1 tracking-tight">
            {summary?.new_admissions_count || 0}
          </div>
          <div className="text-[11px] text-text-muted mt-1">
            New enrollments
          </div>
        </div>

        {/* Renewals */}
        <div className="bg-card-bg border border-panel-border rounded-2xl p-4 shadow-sm">
          <div className="text-xs font-medium text-text-muted uppercase tracking-wider flex items-center justify-between">
            <span>Seat Renewals</span>
            <span className="w-2 h-2 rounded-full bg-sky-500"></span>
          </div>
          <div className="text-2xl sm:text-3xl font-black text-sky-600 dark:text-sky-400 mt-1 tracking-tight">
            {summary?.renewals_count || 0}
          </div>
          <div className="text-[11px] text-text-muted mt-1">
            Renewed members
          </div>
        </div>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="bg-card-bg border border-panel-border rounded-2xl p-4 mb-6 print:hidden shadow-sm flex flex-col md:flex-row items-center justify-between gap-4">
        {/* Search Input */}
        <div className="relative w-full md:w-72">
          <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-muted text-sm">
            🔍
          </span>
          <input
            type="text"
            placeholder="Search by name, ID #, or seat..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-2 bg-background border border-panel-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-rose-500 text-text-main"
          />
        </div>

        {/* Filter Pills */}
        <div className="flex items-center gap-2 flex-wrap w-full md:w-auto">
          {/* Payment Mode Filter */}
          <div className="flex bg-background border border-panel-border rounded-xl p-1 text-xs">
            <button
              onClick={() => setModeFilter("all")}
              className={`px-3 py-1 rounded-lg font-medium transition cursor-pointer ${
                modeFilter === "all"
                  ? "bg-card-bg text-text-main font-semibold shadow-xs"
                  : "text-text-muted hover:text-text-main"
              }`}
            >
              All Modes
            </button>
            <button
              onClick={() => setModeFilter("cash")}
              className={`px-3 py-1 rounded-lg font-medium transition cursor-pointer flex items-center gap-1 ${
                modeFilter === "cash"
                  ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-semibold shadow-xs"
                  : "text-text-muted hover:text-text-main"
              }`}
            >
              💵 Cash ({summary?.cash_count || 0})
            </button>
            <button
              onClick={() => setModeFilter("online")}
              className={`px-3 py-1 rounded-lg font-medium transition cursor-pointer flex items-center gap-1 ${
                modeFilter === "online"
                  ? "bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 font-semibold shadow-xs"
                  : "text-text-muted hover:text-text-main"
              }`}
            >
              📱 Online ({summary?.online_count || 0})
            </button>
          </div>

          {/* Type Filter */}
          <div className="flex bg-background border border-panel-border rounded-xl p-1 text-xs">
            <button
              onClick={() => setTypeFilter("all")}
              className={`px-3 py-1 rounded-lg font-medium transition cursor-pointer ${
                typeFilter === "all"
                  ? "bg-card-bg text-text-main font-semibold shadow-xs"
                  : "text-text-muted hover:text-text-main"
              }`}
            >
              All Types
            </button>
            <button
              onClick={() => setTypeFilter("new")}
              className={`px-3 py-1 rounded-lg font-medium transition cursor-pointer flex items-center gap-1 ${
                typeFilter === "new"
                  ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-semibold shadow-xs"
                  : "text-text-muted hover:text-text-main"
              }`}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
              New ({summary?.new_admissions_count || 0})
            </button>
            <button
              onClick={() => setTypeFilter("renewal")}
              className={`px-3 py-1 rounded-lg font-medium transition cursor-pointer flex items-center gap-1 ${
                typeFilter === "renewal"
                  ? "bg-sky-500/15 text-sky-600 dark:text-sky-400 font-semibold shadow-xs"
                  : "text-text-muted hover:text-text-main"
              }`}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-sky-500"></span>
              Renewals ({summary?.renewals_count || 0})
            </button>
          </div>

          {/* Shift Filter Dropdown */}
          <select
            value={shiftFilter}
            onChange={(e) => setShiftFilter(e.target.value)}
            className="bg-background border border-panel-border rounded-xl px-3 py-1.5 text-xs text-text-main focus:outline-none focus:ring-2 focus:ring-rose-500 cursor-pointer"
          >
            <option value="all">All Shifts</option>
            {shiftsConfig.length > 0 ? (
              shiftsConfig.map((s) => (
                <option key={s.id} value={s.id}>
                  {getShiftNameWithTiming(s)}
                </option>
              ))
            ) : (
              <>
                <option value="full_day">Full Day (6 AM - 12 AM)</option>
                <option value="shift_1">Shift 1 (6 AM - 2 PM)</option>
                <option value="shift_2">Shift 2 (2 PM - 12 AM)</option>
                <option value="shift_3">Shift 3 (4 PM - 12 AM)</option>
              </>
            )}
          </select>
        </div>
      </div>

      {/* Main Table / Content Section */}
      {loading ? (
        <div className="bg-card-bg border border-panel-border rounded-2xl p-16 text-center shadow-sm">
          <div className="w-8 h-8 border-3 border-rose-500 border-t-transparent rounded-full animate-spin mx-auto mb-3"></div>
          <p className="text-sm text-text-muted font-medium">Fetching collections for {displayDateText}...</p>
        </div>
      ) : error ? (
        <div className="bg-rose-500/10 border border-rose-500/30 rounded-2xl p-6 text-center text-rose-600 dark:text-rose-400">
          <p className="font-semibold text-sm">Failed to load data: {error}</p>
          <button
            onClick={() => fetchCollections(selectedDate)}
            className="mt-3 px-4 py-1.5 text-xs bg-rose-600 text-white rounded-xl font-semibold hover:bg-rose-500 transition cursor-pointer"
          >
            Try Again
          </button>
        </div>
      ) : filteredPayments.length === 0 ? (
        <div className="bg-card-bg border border-panel-border rounded-2xl p-16 text-center shadow-sm">
          <div className="text-4xl mb-3">📭</div>
          <h3 className="text-lg font-bold text-text-main">No fee payments found</h3>
          <p className="text-xs text-text-muted max-w-sm mx-auto mt-1">
            {payments.length === 0
              ? `No students paid their fees on ${displayDateText}.`
              : "No payments match your current search and filter criteria."}
          </p>
          {isToday && payments.length === 0 && (
            <Link
              href={`/l/${encodeURIComponent(slug)}/new-receipt`}
              className="inline-block mt-4 px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold rounded-xl transition"
            >
              + Generate New Receipt
            </Link>
          )}
        </div>
      ) : (
        <div className="bg-card-bg border border-panel-border rounded-2xl overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-panel-border bg-neutral-500/5 text-text-muted font-semibold uppercase tracking-wider">
                  <th className="py-3.5 px-4">Time</th>
                  <th className="py-3.5 px-4">Student</th>
                  <th className="py-3.5 px-4">ID</th>
                  <th className="py-3.5 px-4">Seat</th>
                  <th className="py-3.5 px-4">Plan / Shift</th>
                  <th className="py-3.5 px-4">Type</th>
                  <th className="py-3.5 px-4">Mode</th>
                  <th className="py-3.5 px-4 text-right">Amount</th>
                  <th className="py-3.5 px-4 text-center print:hidden">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-panel-border">
                {filteredPayments.map((p) => {
                  const isFloating = p.shift_type === "floating" || p.seat_number === 9999 || p.seat_number === 0;
                  const shiftLabel = isFloating
                    ? "Floating Pass (Daily Seating)"
                    : getShiftDisplayLabel(
                        p.shift_type,
                        p.subscription_type,
                        shiftsConfig.length > 0 ? shiftsConfig : DEFAULT_SHIFTS
                      );

                  const modeText = p.payment_mode === "online" ? "Online (UPI)" : "Cash";
                  const libDisplayName = libraryName || (slug !== "target-library" ? slug.replace(/-/g, " ").toUpperCase() : "The Target Library");
                  const seatTextForWa = isFloating ? "Floating Pass (Daily Vacancy Access)" : formatSeatDisplay(p.seat_number, p.shift_type, "Seat #");
                  const whatsappMessage = encodeURIComponent(
                    `Hello ${p.student_name.trim()}! Your fee payment of ₹${p.amount_paid} (${modeText}) for ${seatTextForWa} at ${libDisplayName} has been recorded.\n\nView Pass & Receipt: ${receiptAbsoluteUrl(p.receipt_no)}`
                  );

                  return (
                    <tr
                      key={p.receipt_no}
                      className="hover:bg-neutral-500/5 transition-colors group"
                    >
                      {/* Time */}
                      <td className="py-3.5 px-4 whitespace-nowrap font-medium text-text-muted">
                        {p.payment_time || "—"}
                      </td>

                      {/* Student Name & Phone */}
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-text-main text-sm">
                          {p.student_name}
                        </div>
                        {p.student_phone && (
                          <a
                            href={`tel:${p.student_phone}`}
                            className="text-[11px] text-text-muted hover:text-rose-500 transition"
                          >
                            📞 {p.student_phone}
                          </a>
                        )}
                      </td>

                      {/* Student ID */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className="font-mono bg-neutral-500/10 px-2 py-0.5 rounded-md font-semibold text-text-main text-[11px]">
                          #{p.student_id}
                        </span>
                      </td>

                      {/* Seat Number */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {isFloating ? (
                          <span className="font-bold text-xs bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 px-2.5 py-1 rounded-lg inline-flex items-center gap-1">
                            <span>🌐</span> Floating
                          </span>
                        ) : (
                          <span className="font-bold text-xs bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 px-2.5 py-1 rounded-lg">
                            {formatSeatDisplay(p.seat_number, p.shift_type, "Seat ")}
                          </span>
                        )}
                      </td>

                      {/* Shift & Sheet */}
                      <td className="py-3.5 px-4">
                        <div className="font-medium text-text-main">{shiftLabel}</div>
                        {p.has_sheet && (
                          <span className="inline-block mt-0.5 text-[10px] bg-amber-500/15 text-amber-600 dark:text-amber-400 px-1.5 py-0.5 rounded font-medium">
                            + Desk Sheet
                          </span>
                        )}
                      </td>

                      {/* New vs Renewal */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {p.is_new_admission ? (
                          <span className="inline-flex items-center gap-1 bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20 text-[11px] font-semibold px-2 py-0.5 rounded-full">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                            New Admission
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 bg-sky-500/15 text-sky-700 dark:text-sky-400 border border-sky-500/20 text-[11px] font-semibold px-2 py-0.5 rounded-full">
                            <span className="w-1.5 h-1.5 rounded-full bg-sky-500"></span>
                            Renewal
                          </span>
                        )}
                      </td>

                      {/* Payment Mode */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {p.payment_mode === "split" ? (
                          <span className="inline-flex items-center gap-1 bg-purple-500/15 text-purple-700 dark:text-purple-400 border border-purple-500/20 text-[11px] font-semibold px-2 py-0.5 rounded-full">
                            🔀 ₹{p.cash_amount ?? 0} Cash + ₹{p.online_amount ?? 0} UPI
                          </span>
                        ) : p.payment_mode === "online" ? (
                          <span className="inline-flex items-center gap-1 bg-indigo-500/15 text-indigo-700 dark:text-indigo-400 border border-indigo-500/20 text-[11px] font-semibold px-2 py-0.5 rounded-full">
                            📱 Online
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20 text-[11px] font-semibold px-2 py-0.5 rounded-full">
                            💵 Cash
                          </span>
                        )}
                      </td>

                      {/* Amount Paid */}
                      <td className="py-3.5 px-4 whitespace-nowrap text-right font-black text-sm text-emerald-600 dark:text-emerald-400">
                        <div>₹{p.amount_paid.toLocaleString("en-IN")}</div>
                        {(() => {
                          const variance = computeFeeVariance(p.amount_paid, p.expected_amount);
                          if (!variance.hasVariance && !p.fee_note) return null;
                          return (
                            <div className="mt-0.5 flex flex-col items-end gap-0.5">
                              {variance.hasVariance && (
                                <span
                                  className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded ${
                                    variance.type === "less"
                                      ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                                      : "bg-sky-500/15 text-sky-700 dark:text-sky-300"
                                  }`}
                                >
                                  {variance.label}
                                </span>
                              )}
                              {p.fee_note && (
                                <span className="text-[10px] font-normal text-text-muted italic max-w-[160px] truncate" title={p.fee_note}>
                                  {p.fee_note}
                                </span>
                              )}
                            </div>
                          );
                        })()}
                      </td>

                      {/* Actions */}
                      <td className="py-3.5 px-4 whitespace-nowrap text-center print:hidden">
                        <div className="flex items-center justify-center gap-1.5">
                          <Link
                            href={`/receipts/${p.receipt_no}`}
                            target="_blank"
                            className="px-2.5 py-1 rounded-lg bg-card-bg border border-panel-border hover:bg-neutral-100 dark:hover:bg-neutral-800 text-[11px] font-semibold transition"
                            title="View Receipt & Pass"
                          >
                            🎟️ Pass
                          </Link>

                          <button
                            type="button"
                            onClick={() =>
                              setEditingReceipt({
                                receipt_no: p.receipt_no,
                                student_id: p.student_id,
                                student_name: p.student_name,
                                student_phone: p.student_phone,
                                seat_id: p.seat_id,
                                seat_number: p.seat_number,
                                subscription_type: p.subscription_type,
                                shift_type: p.shift_type,
                                has_sheet: p.has_sheet,
                                amount_paid: p.amount_paid,
                                expected_amount: p.expected_amount ?? null,
                                fee_note: p.fee_note ?? null,
                                payment_mode: p.payment_mode === "online" ? "online" : "cash",
                                start_date: p.start_date,
                                end_date: p.end_date,
                              })
                            }
                            className="px-2.5 py-1 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-400 border border-amber-500/20 text-[11px] font-semibold transition cursor-pointer"
                            title="Owner: Edit plan, fees, or cancel subscription"
                          >
                            ✏️ Edit
                          </button>

                          {p.student_phone && (
                            <a
                              href={`https://wa.me/91${p.student_phone.replace(/\D/g, "")}?text=${whatsappMessage}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-2 py-1 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 hover:bg-emerald-500/20 text-[11px] font-semibold transition"
                              title="Share on WhatsApp"
                            >
                              💬 WA
                            </a>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Table Footer */}
          <div className="p-4 bg-neutral-500/5 border-t border-panel-border flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-text-muted">
            <div>
              Showing <span className="font-bold text-text-main">{filteredPayments.length}</span> of{" "}
              <span className="font-bold text-text-main">{payments.length}</span> payments on {displayDateText}
            </div>
            <div className="font-semibold text-text-main text-sm">
              Day Subtotal:{" "}
              <span className="text-emerald-600 dark:text-emerald-400 font-extrabold">
                ₹{filteredPayments.reduce((sum, p) => sum + p.amount_paid, 0).toLocaleString("en-IN")}
              </span>
            </div>
          </div>
        </div>
      )}
        </>
      )}

      {/* Owner Edit Receipt Modal */}
      {editingReceipt && (
        <EditReceiptModal
          receipt={editingReceipt}
          isOpen={!!editingReceipt}
          onClose={() => setEditingReceipt(null)}
          onSuccess={() => fetchCollections(selectedDate, true)}
          shiftsConfig={shiftsConfig}
          slug={slug}
        />
      )}

      {/* Flag Receipt Reason Modal (avoids window.prompt blocks in mobile/PWA WebViews) */}
      {flagTargetReceiptNo !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-card-bg border border-panel-border p-5 shadow-2xl space-y-4">
            <div>
              <h3 className="text-base font-extrabold text-text-main flex items-center gap-2">
                <span className="text-rose-500">⚠</span> Flag Receipt #{flagTargetReceiptNo}
              </h3>
              <p className="text-xs text-text-muted mt-1">
                Flagged receipts are excluded from Official Verified Earnings until resolved.
              </p>
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-text-muted mb-1.5">
                Reason / Note (Optional)
              </label>
              <input
                type="text"
                value={flagNoteInput}
                onChange={(e) => setFlagNoteInput(e.target.value)}
                placeholder="e.g. UTR / bank credit mismatch"
                autoFocus
                className="w-full rounded-xl border border-panel-border bg-background px-3 py-2 text-sm text-text-main focus:outline-none focus:ring-2 focus:ring-rose-500/40"
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setFlagTargetReceiptNo(null)}
                className="px-3.5 py-2 rounded-xl border border-panel-border text-xs font-semibold text-text-muted hover:text-text-main cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={verifyingReceiptNo === flagTargetReceiptNo}
                onClick={async () => {
                  const targetNo = flagTargetReceiptNo;
                  const note = flagNoteInput;
                  setFlagTargetReceiptNo(null);
                  await handleVerifyReceipt(targetNo, "flagged", note);
                }}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                ⚠ Confirm Flag
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function CollectionsView({ tenantSlug }: { tenantSlug?: string }) {
  return (
    <Suspense fallback={<div className="p-12 text-center text-xs text-text-muted">Loading collections ledger...</div>}>
      <CollectionsContent tenantSlug={tenantSlug} />
    </Suspense>
  );
}
