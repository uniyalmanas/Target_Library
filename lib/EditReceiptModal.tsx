"use client";
import { computeEndDate, computeDaysBetween, getTodayIST, computeCustomDaysEnd, computeCalendarMonthEnd } from "@/lib/dates";
import { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { getStoredSession, setStoredSession, isSuperAdminAuthenticated } from "@/lib/auth";
import { ShiftConfig, SectionConfig } from "@/lib/types";
import { DEFAULT_SHIFTS } from "@/lib/tenant";
import { fetchLibrarySettingsCached } from "@/lib/clientTenantCache";
import { computeFeeVariance } from "@/lib/feeVariance";
import { sortShiftsChronologically, getShiftNameWithTiming, resolveShift } from "@/lib/shifts";

export interface EditableReceipt {
  receipt_no: number;
  student_id: number;
  student_name?: string;
  student_phone?: string | null;
  aadhar_no?: string | null;
  seat_id?: number;
  seat_number: number;
  subscription_type: "full_day" | "half_day";
  shift_type: string | null;
  has_sheet: boolean;
  amount_paid: number;
  expected_amount?: number | null;
  fee_note?: string | null;
  payment_mode?: "cash" | "online";
  start_date: string;
  end_date: string;
}

interface EditReceiptModalProps {
  receipt: EditableReceipt;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (updatedReceipt?: any) => void;
  shiftsConfig?: ShiftConfig[];
  slug?: string;
}

// Using centralized timezone-safe date helpers from @/lib/dates

export default function EditReceiptModal({
  receipt,
  isOpen,
  onClose,
  onSuccess,
  shiftsConfig,
  slug,
}: EditReceiptModalProps) {
  // Auth state
  const [isOwnerAuthenticated, setIsOwnerAuthenticated] = useState(() => {
    if (typeof window === "undefined") return false;
    return (
      isSuperAdminAuthenticated() ||
      sessionStorage.getItem("target_lib_owner_auth") === "true" ||
      localStorage.getItem("target_lib_owner_auth") === "true" ||
      sessionStorage.getItem("target_lib_auth") === "true" ||
      localStorage.getItem("target_lib_auth") === "true" ||
      Boolean(getStoredSession())
    );
  });
  const [passcode, setPasscode] = useState("");
  const [showPasscode, setShowPasscode] = useState(false);
  const [passcodeError, setPasscodeError] = useState("");

  // Dynamic Shift, Capacity & Hall Configurations
  const [effectiveShifts, setEffectiveShifts] = useState<ShiftConfig[]>(() => {
    return sortShiftsChronologically(shiftsConfig && shiftsConfig.length > 0 ? shiftsConfig : DEFAULT_SHIFTS);
  });
  const [totalSeats, setTotalSeats] = useState<number>(297);
  const [sectionsConfig, setSectionsConfig] = useState<SectionConfig[]>([]);
  const [selectedHallId, setSelectedHallId] = useState<string>("");

  // Edit form state
  const [studentIdInput, setStudentIdInput] = useState(String(receipt.student_id));
  const [idConflict, setIdConflict] = useState<{ student_id: number; name: string } | null>(null);
  const [idAvailable, setIdAvailable] = useState(false);
  const [name, setName] = useState(receipt.student_name || "");
  const [phone, setPhone] = useState(receipt.student_phone || "");
  const [aadharNo, setAadharNo] = useState(receipt.aadhar_no || "");
  const [seatNumber, setSeatNumber] = useState(receipt.seat_number.toString());
  const [subscriptionType, setSubscriptionType] = useState<"full_day" | "half_day">(
    receipt.subscription_type
  );
  const [shiftType, setShiftType] = useState<string>(
    receipt.shift_type || "shift_1"
  );
  const [hasSheet, setHasSheet] = useState(receipt.has_sheet);
  const [startDate, setStartDate] = useState(receipt.start_date);
  const [endDate, setEndDate] = useState(receipt.end_date);
  const [amount, setAmount] = useState<number>(receipt.amount_paid);
  const [expectedAmount, setExpectedAmount] = useState<number>(
    receipt.expected_amount ?? receipt.amount_paid
  );
  const [feeNote, setFeeNote] = useState<string>(receipt.fee_note || "");
  const [paymentMode, setPaymentMode] = useState<"cash" | "online">(receipt.payment_mode || "cash");

  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (shiftsConfig && shiftsConfig.length > 0) {
      setEffectiveShifts(sortShiftsChronologically(shiftsConfig));
    }
    const session = getStoredSession();
    const targetSlug = slug || session?.librarySlug || "target-library";
    fetchLibrarySettingsCached(targetSlug)
      .then((data) => {
        if ((!shiftsConfig || shiftsConfig.length === 0) && data?.settings?.shifts_config && data.settings.shifts_config.length > 0) {
          setEffectiveShifts(sortShiftsChronologically(data.settings.shifts_config));
        }
        if (data?.settings?.total_seats) {
          setTotalSeats(Number(data.settings.total_seats));
        }
        let loadedSections: SectionConfig[] =
          Array.isArray(data?.settings?.sections_config) && data.settings.sections_config.length > 0
            ? data.settings.sections_config
            : [];
        if (loadedSections.length === 0 && typeof window !== "undefined") {
          try {
            const localSec = JSON.parse(localStorage.getItem(`libraryos_sections_config_${targetSlug}`) || "[]");
            if (Array.isArray(localSec) && localSec.length > 0) loadedSections = localSec;
          } catch {}
        }
        if (loadedSections.length > 0) {
          setSectionsConfig(loadedSections);
          const matchedHall = loadedSections.find(
            (s) => receipt.seat_number >= s.from_seat && receipt.seat_number <= s.to_seat
          );
          if (matchedHall) {
            setSelectedHallId(matchedHall.id);
            if (matchedHall.restart_numbering) {
              setSeatNumber(String(receipt.seat_number - matchedHall.from_seat + 1));
            }
          } else {
            setSelectedHallId(loadedSections[0].id);
          }
        }
      })
      .catch(() => {});
  }, [shiftsConfig, slug, receipt.seat_number]);
  const [deleting, setDeleting] = useState(false);
  const [vacating, setVacating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Instant live check as owner types a new Candidate ID
  useEffect(() => {
    const trimmed = studentIdInput.trim();
    const parsed = Number(trimmed);
    if (!trimmed || !Number.isInteger(parsed) || parsed <= 0 || parsed === receipt.student_id) {
      setIdConflict(null);
      setIdAvailable(false);
      return;
    }
    const timer = setTimeout(() => {
      const session = getStoredSession();
      const headers: Record<string, string> = {};
      if (session?.token) headers["Authorization"] = `Bearer ${session.token}`;
      const activeSlug = slug || session?.librarySlug || "target-library";
      fetch(`/api/members/${parsed}?slug=${encodeURIComponent(activeSlug)}`, { headers })
        .then(async (r) => {
          if (r.ok) {
            const d = await r.json();
            if (d?.member) {
              setIdConflict({ student_id: parsed, name: d.member.name });
              setIdAvailable(false);
              return;
            }
          }
          if (r.status === 404) {
            setIdConflict(null);
            setIdAvailable(true);
          }
        })
        .catch(() => {});
    }, 250);
    return () => clearTimeout(timer);
  }, [studentIdInput, receipt.student_id]);

  if (!isOpen) return null;

  // Verify owner password via server API
  const handlePasscodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = passcode.trim();
    if (!clean) {
      setPasscodeError("Please enter the owner passcode.");
      return;
    }

    try {
      const session = getStoredSession();
      const targetSlug = slug || session?.librarySlug || "target-library";
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: targetSlug,
          role: "owner",
          password: clean,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        sessionStorage.setItem("target_lib_owner_auth", "true");
        localStorage.setItem("target_lib_owner_auth", "true");
        setStoredSession({
          ...session,
          role: "owner",
          librarySlug: data.user?.slug || targetSlug,
          username: data.user?.username || session.username || "owner",
          fullName: data.user?.fullName || session.fullName || "Library Owner",
        });
        setIsOwnerAuthenticated(true);
        setPasscodeError("");
      } else {
        setPasscodeError(data.error || "Invalid Owner passcode. Access restricted to library owner.");
      }
    } catch {
      setPasscodeError("Invalid Owner passcode. Access restricted to library owner.");
    }
  };

  // Helper to compute standard rate
  const getStandardRate = (subType = subscriptionType, sType = shiftType, sheet = hasSheet) => {
    if (subType === "full_day") {
      const full = effectiveShifts.find((s) => s.id === "full_day");
      if (full) return sheet ? full.sheet_price : full.base_price;
      return sheet ? 1200 : 900;
    } else {
      const resolved = resolveShift(sType, effectiveShifts);
      if (resolved) return sheet ? resolved.sheet_price : resolved.base_price;
      const firstHalf = effectiveShifts.find((s) => s.id !== "full_day");
      if (firstHalf) return sheet ? firstHalf.sheet_price : firstHalf.base_price;
      return sheet ? 900 : 600;
    }
  };

  // Auto-suggest fee when plan or tenure is modified
  const handlePlanChange = (newSubType: "full_day" | "half_day", newShift = shiftType, newSheet = hasSheet) => {
    setSubscriptionType(newSubType);
    setShiftType(newShift);
    setHasSheet(newSheet);

    const days = computeDaysBetween(startDate, endDate);
    const monthlyRate = getStandardRate(newSubType, newShift, newSheet);
    if (days >= 28 && days <= 31) {
      setAmount(monthlyRate);
    } else {
      setAmount(Math.round((monthlyRate / 30) * days));
    }
  };

  // Submit edits
  const handleSaveChanges = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);

    const cleanPhone = phone.replace(/\D/g, "");


    if (cleanPhone && cleanPhone.length !== 10) {


      setError("Phone number must be exactly 10 digits.");


      setSaving(false);


      return;


    }



    try {
      const parsedNewId = Number(studentIdInput.trim());
      if (!Number.isInteger(parsedNewId) || parsedNewId <= 0) {
        throw new Error("Candidate ID must be a positive whole number.");
      }

      if (parsedNewId !== receipt.student_id) {
        const session = getStoredSession();
        const idHeaders: Record<string, string> = {
          "Content-Type": "application/json",
        };
        if (session?.token) {
          idHeaders["Authorization"] = `Bearer ${session.token}`;
        }
        const idRes = await fetch(`/api/members/${receipt.student_id}`, {
          method: "PATCH",
          headers: idHeaders,
          body: JSON.stringify({ new_student_id: parsedNewId, slug: slug || session?.librarySlug }),
        });
        const idData = await idRes.json();
        if (!idRes.ok) {
          throw new Error(idData.error || "Failed to update Candidate ID");
        }
      }

      const selectedHall = sectionsConfig.find((s) => s.id === selectedHallId) || null;
      const rawSeatNum = Number(seatNumber);
      let actualSeatNum = rawSeatNum;
      if (selectedHall) {
        if (selectedHall.restart_numbering) {
          const maxInHall = selectedHall.to_seat - selectedHall.from_seat + 1;
          if (!Number.isInteger(rawSeatNum) || rawSeatNum < 1 || rawSeatNum > maxInHall) {
            throw new Error(`Seat number for ${selectedHall.name} must be between 1 and ${maxInHall}.`);
          }
          actualSeatNum = selectedHall.from_seat + rawSeatNum - 1;
        } else if (!Number.isInteger(rawSeatNum) || rawSeatNum < selectedHall.from_seat || rawSeatNum > selectedHall.to_seat) {
          throw new Error(`Seat number for ${selectedHall.name} must be between ${selectedHall.from_seat} and ${selectedHall.to_seat}.`);
        }
      }

      const session = getStoredSession();
      const putHeaders: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (session?.token) {
        putHeaders["Authorization"] = `Bearer ${session.token}`;
      }
      const res = await fetch("/api/receipts", {
        method: "PUT",
        headers: putHeaders,
        body: JSON.stringify({
          receipt_no: receipt.receipt_no,
          seat_number: actualSeatNum,
          subscription_type: subscriptionType,
          shift_type: subscriptionType === "half_day" ? shiftType : null,
          has_sheet: hasSheet,
          amount_paid: Number(amount),
          expected_amount: expectedAmount > 0 ? Number(expectedAmount) : Number(amount),
          fee_note: feeNote.trim() || null,
          payment_mode: paymentMode,
          start_date: startDate,
          end_date: endDate,
          name: name.trim(),
          phone: cleanPhone || null,
          aadhar_no: aadharNo.trim() || null,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to update receipt");
      }

      onSuccess(data.receipt);
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Error saving changes");
    } finally {
      setSaving(false);
    }
  };

  // Early vacate
  const handleVacateEarly = async () => {
    if (!confirm(`Are you sure you want to vacate Seat #${seatNumber} early? The student's validity will end as of yesterday and the seat will become green immediately.`)) {
      return;
    }

    setVacating(true);
    setError(null);
    try {
      const parsedNewId = Number(studentIdInput.trim());
      if (!Number.isInteger(parsedNewId) || parsedNewId <= 0) {
        throw new Error("Candidate ID must be a positive whole number.");
      }

      if (parsedNewId !== receipt.student_id) {
        const session = getStoredSession();
        const idHeaders: Record<string, string> = {
          "Content-Type": "application/json",
        };
        if (session?.token) {
          idHeaders["Authorization"] = `Bearer ${session.token}`;
        }
        const idRes = await fetch(`/api/members/${receipt.student_id}`, {
          method: "PATCH",
          headers: idHeaders,
          body: JSON.stringify({ new_student_id: parsedNewId, slug: slug || session?.librarySlug }),
        });
        const idData = await idRes.json();
        if (!idRes.ok) {
          throw new Error(idData.error || "Failed to update Candidate ID");
        }
      }

      const res = await fetch("/api/receipts", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ receipt_no: receipt.receipt_no }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to vacate seat");
      onSuccess(data.receipt);
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Error vacating seat");
    } finally {
      setVacating(false);
    }
  };

  // Cancel & Delete receipt
  const handleDeleteReceipt = async () => {
    const confirmation = prompt(
      `⚠️ PERMANENT CANCELLATION & INCOME ADJUSTMENT:\n\nDeleting Receipt #${receipt.receipt_no} will:\n1. Free Seat #${seatNumber} immediately.\n2. Deduct ₹${receipt.amount_paid} from your daily, monthly, and lifetime collections.\n\nType DELETE to confirm:`
    );

    if (confirmation !== "DELETE") {
      return;
    }

    setDeleting(true);
    setError(null);
    try {
      const session = getStoredSession();
      const delHeaders: Record<string, string> = {};
      if (session?.token) {
        delHeaders["Authorization"] = `Bearer ${session.token}`;
      }
      const res = await fetch(`/api/receipts?receipt_no=${receipt.receipt_no}`, {
        method: "DELETE",
        headers: delHeaders,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to delete receipt");
      onSuccess(data.receipt);
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Error deleting receipt");
    } finally {
      setDeleting(false);
    }
  };

  const daysCount = computeDaysBetween(startDate, endDate);
  const amountDiff = Number(amount) - Number(receipt.amount_paid);

  const modalContent = (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 md:p-6 bg-black/75 backdrop-blur-sm animate-fade-in overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="my-auto bg-card-bg border border-panel-border rounded-3xl w-full max-w-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header: shrink-0 pinned at top */}
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-panel-border bg-neutral-500/5 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="text-xl shrink-0">✏️</span>
            <div className="min-w-0">
              <h2 className="text-base font-extrabold text-text-main break-words">
                Edit Receipt #{receipt.receipt_no}
              </h2>
              <p className="text-[11px] text-text-muted break-words">
                Owner Control &bull; Candidate #{receipt.student_id} &bull; Seat {receipt.seat_number}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-neutral-500/10 hover:bg-neutral-500/20 text-text-muted hover:text-text-main flex items-center justify-center text-sm font-bold cursor-pointer transition shrink-0 ml-2"
            title="Close"
          >
            ✕
          </button>
        </div>

        {/* OWNER PASSCODE GATE */}
        {!isOwnerAuthenticated ? (
          <form onSubmit={handlePasscodeSubmit} className="p-6 space-y-4 text-center overflow-y-auto flex-1 overscroll-contain">
            <div className="w-12 h-12 rounded-full bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 flex items-center justify-center text-2xl mx-auto mb-2">
              🔒
            </div>
            <h3 className="text-sm font-bold text-text-main">Owner Passcode Required</h3>
            <p className="text-xs text-text-muted max-w-xs mx-auto">
              Only the Library Owner is authorized to modify student plans, edit fees, or cancel subscriptions.
            </p>

            <div className="max-w-xs mx-auto space-y-1.5">
              <div className="flex items-center justify-end mb-1">
                <button
                  type="button"
                  onClick={() => setShowPasscode((prev) => !prev)}
                  className="text-[10px] font-bold text-rose-600 dark:text-rose-400 hover:underline flex items-center gap-1 cursor-pointer select-none"
                >
                  <span>{showPasscode ? "🙈 Hide" : "👁️ Show"}</span>
                </button>
              </div>
              <div className="relative">
                <input
                  type={showPasscode ? "text" : "password"}
                  placeholder="Enter Owner Passcode"
                  value={passcode}
                  onChange={(e) => {
                    setPasscode(e.target.value);
                    setPasscodeError("");
                  }}
                  className="w-full text-center px-4 py-2.5 bg-background border border-panel-border rounded-xl text-sm font-mono focus:outline-none focus:ring-2 focus:ring-rose-500 pr-10"
                  autoFocus
                />
                <button
                  type="button"
                  onClick={() => setShowPasscode((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-main text-sm transition select-none cursor-pointer"
                  title={showPasscode ? "Hide password" : "Show password"}
                  aria-label={showPasscode ? "Hide password" : "Show password"}
                >
                  {showPasscode ? "🙈" : "👁️"}
                </button>
              </div>
              {passcodeError && (
                <p className="text-rose-600 dark:text-rose-400 text-xs font-semibold mt-1.5">
                  {passcodeError}
                </p>
              )}
            </div>

            <div className="flex gap-2 justify-center pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-semibold rounded-xl border border-panel-border bg-card-bg hover:bg-neutral-100 dark:hover:bg-neutral-800 transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 text-xs font-semibold rounded-xl bg-rose-600 hover:bg-rose-500 text-white transition cursor-pointer shadow-sm"
              >
                Unlock Edit Mode
              </button>
            </div>
          </form>
        ) : (
          /* EDIT FORM */
          <form onSubmit={handleSaveChanges} className="p-4 sm:p-6 space-y-4 overflow-y-auto flex-1 overscroll-contain">
            {error && (
              <div className="p-3 bg-rose-500/10 border border-rose-500/30 rounded-xl text-xs text-rose-600 dark:text-rose-400 font-semibold">
                {error}
              </div>
            )}

            {/* Candidate ID (Owner Register Sync) */}
            <div>
              <label className="block text-[11px] font-semibold text-text-muted mb-1 flex items-center justify-between">
                <span>Candidate ID (Register ID)</span>
                <span className="text-[10px] text-text-muted font-normal">Unique per student</span>
              </label>
              <input
                type="number"
                min={1}
                name="student_id"
                id="edit_student_id"
                value={studentIdInput}
                onChange={(e) => setStudentIdInput(e.target.value)}
                className={`w-full px-3 py-2 bg-background border rounded-xl text-xs font-mono font-semibold text-text-main focus:outline-none focus:ring-2 ${
                  idConflict
                    ? "border-rose-500 focus:ring-rose-500"
                    : idAvailable
                    ? "border-emerald-500 focus:ring-emerald-500"
                    : "border-panel-border focus:ring-rose-500"
                }`}
                required
              />
              {idConflict && (
                <p className="text-[11px] text-rose-500 font-semibold mt-1">
                  ⚠️ ID #{idConflict.student_id} is already assigned to {idConflict.name}. No two IDs can match.
                </p>
              )}
              {idAvailable && !idConflict && (
                <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold mt-1">
                  ✓ ID #{studentIdInput.trim()} is available
                </p>
              )}
            </div>

            {/* Candidate Name & Phone */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-text-muted mb-1">
                  Candidate Name *
                </label>
                <input
                  type="text"
                  name="name"
                  id="edit_student_name"
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 bg-background border border-panel-border rounded-xl text-xs font-semibold text-text-main focus:outline-none focus:ring-2 focus:ring-rose-500"
                  required
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-[11px] font-semibold text-text-muted">
                    WhatsApp Phone Number
                  </label>
                  <span className={`text-[10px] font-mono font-bold ${
                    phone.replace(/\D/g, "").length === 10 ? "text-emerald-500" : "text-text-muted"
                  }`}>
                    {phone.replace(/\D/g, "").length}/10
                  </span>
                </div>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-mono text-text-muted pointer-events-none select-none font-bold">
                    +91
                  </span>
                  <input
                    type="tel"
                    name="phone"
                    id="edit_student_phone"
                    autoComplete="tel"
                    inputMode="numeric"
                    maxLength={10}
                    pattern="[0-9]{10}"
                    value={phone}
                    onChange={(e) => {
                      const digits = e.target.value.replace(/\D/g, "").slice(0, 10);
                      setPhone(digits);
                    }}
                    placeholder="9876543210"
                    className="w-full pl-11 pr-3 py-2 bg-background border border-panel-border rounded-xl text-xs font-mono font-semibold text-text-main focus:outline-none focus:ring-2 focus:ring-rose-500"
                  />
                </div>
              </div>
            </div>

            {/* Aadhaar Number (Optional) */}
            <div>
              <label className="block text-[11px] font-semibold text-text-muted mb-1 flex items-center justify-between">
                <span>Aadhaar Card Number (Optional)</span>
                <span className="text-[10px] text-text-muted font-normal">Candidate Integrity</span>
              </label>
              <input
                type="text"
                name="aadhar"
                id="edit_student_aadhar"
                autoComplete="off"
                inputMode="numeric"
                maxLength={14}
                value={aadharNo}
                onChange={(e) => {
                  const raw = e.target.value.replace(/\D/g, "").slice(0, 12);
                  const formatted = raw.replace(/(\d{4})(?=\d)/g, "$1 ");
                  setAadharNo(formatted);
                }}
                placeholder="12-digit Aadhaar (e.g. 5432 1098 7654)"
                className="w-full px-3 py-2 bg-background border border-panel-border rounded-xl text-xs font-mono text-text-main focus:outline-none focus:ring-2 focus:ring-rose-500"
              />
            </div>

            {/* Classroom / Hall & Seat Number */}
            {(() => {
              const selectedHall = sectionsConfig.find((s) => s.id === selectedHallId) || null;
              const minSeat = selectedHall
                ? selectedHall.restart_numbering
                  ? 1
                  : selectedHall.from_seat
                : 1;
              const maxSeat = selectedHall
                ? selectedHall.restart_numbering
                  ? selectedHall.to_seat - selectedHall.from_seat + 1
                  : selectedHall.to_seat
                : totalSeats;
              return (
                <div className={sectionsConfig.length > 0 ? "grid grid-cols-1 sm:grid-cols-2 gap-3" : ""}>
                  {sectionsConfig.length > 0 && (
                    <div>
                      <label className="block text-[11px] font-semibold text-text-muted mb-1">
                        Classroom / Hall
                      </label>
                      <select
                        value={selectedHallId}
                        onChange={(e) => setSelectedHallId(e.target.value)}
                        className="w-full px-3 py-2 bg-background border border-panel-border rounded-xl text-xs font-bold text-text-main focus:outline-none focus:ring-2 focus:ring-rose-500"
                      >
                        {sectionsConfig.map((sec) => {
                          const count = Math.max(1, sec.to_seat - sec.from_seat + 1);
                          return (
                            <option key={sec.id} value={sec.id}>
                              {sec.name} ({sec.restart_numbering ? `1–${count}` : `${sec.from_seat}–${sec.to_seat}`})
                            </option>
                          );
                        })}
                      </select>
                    </div>
                  )}
                  <div>
                    <label className="block text-[11px] font-semibold text-text-muted mb-1">
                      Allocated Seat ({minSeat} – {maxSeat})
                    </label>
                    <input
                      type="number"
                      min={minSeat}
                      max={maxSeat}
                      value={seatNumber}
                      onChange={(e) => setSeatNumber(e.target.value)}
                      className="w-full px-3 py-2 bg-background border border-panel-border rounded-xl text-xs font-bold text-text-main focus:outline-none focus:ring-2 focus:ring-rose-500 font-mono"
                      required
                    />
                  </div>
                </div>
              );
            })()}

            {/* Subscription & Shift */}
            <div className="bg-background border border-panel-border rounded-xl p-3 space-y-2.5">
              <label className="block text-[10px] font-extrabold uppercase tracking-wider text-text-muted">
                Subscription Plan
              </label>
              <div className="flex gap-4">
                <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                  <input
                    type="radio"
                    name="editSubType"
                    checked={subscriptionType === "full_day"}
                    onChange={() => handlePlanChange("full_day")}
                    className="accent-rose-600"
                  />
                  <span>
                    {(() => {
                      const full = effectiveShifts.find((s) => s.id === "full_day");
                      return full ? getShiftNameWithTiming(full) : "Full Day (6 AM - 12 AM)";
                    })()}
                  </span>
                </label>
                <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                  <input
                    type="radio"
                    name="editSubType"
                    checked={subscriptionType === "half_day"}
                    onChange={() => handlePlanChange("half_day")}
                    className="accent-rose-600"
                  />
                  <span>Half Day / Shifted</span>
                </label>
              </div>

              {subscriptionType === "half_day" && (
                <div className="pt-2.5 border-t border-panel-border/50 space-y-2">
                  <label className="block text-[10px] text-text-muted font-bold">
                    Select Shift Window
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    {effectiveShifts
                      .filter((s) => s.id !== "full_day")
                      .map((s) => {
                        const isSelected =
                          shiftType === s.id ||
                          (s.id === "shift_1" && shiftType === "morning") ||
                          (s.id === "shift_2" && shiftType === "evening");
                        return (
                          <label
                            key={s.id}
                            className={`flex items-center gap-2 p-2.5 rounded-xl border cursor-pointer transition ${
                              isSelected
                                ? "border-rose-500 bg-rose-500/10 font-bold text-rose-700 dark:text-rose-300 shadow-xs"
                                : "border-panel-border bg-background hover:bg-neutral-500/5 text-text-main"
                            }`}
                          >
                            <input
                              type="radio"
                              name="editShift"
                              checked={isSelected}
                              onChange={() => handlePlanChange("half_day", s.id)}
                              className="accent-rose-600 shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="truncate text-xs font-semibold">{getShiftNameWithTiming(s)}</div>
                              <div className="text-[10px] text-text-muted">
                                ₹{hasSheet ? s.sheet_price : s.base_price}/mo
                              </div>
                            </div>
                          </label>
                        );
                      })}
                  </div>
                </div>
              )}

              <div className="pt-2 border-t border-panel-border/50">
                <label className="flex items-center gap-2 text-xs cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={hasSheet}
                    onChange={(e) => handlePlanChange(subscriptionType, shiftType, e.target.checked)}
                    className="accent-rose-600 rounded"
                  />
                  Include sheets / desk space (+₹300)
                </label>
              </div>
            </div>

            {/* Dates & Tenure */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-text-muted mb-1">
                  Start Date
                </label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => {
                    const newS = e.target.value;
                    setStartDate(newS);
                    if (newS) {
                      if (daysCount >= 28 && daysCount <= 31) {
                        setEndDate(computeCalendarMonthEnd(newS, 1));
                      } else {
                        setEndDate(computeCustomDaysEnd(newS, daysCount));
                      }
                    }
                  }}
                  className="w-full px-3 py-2 bg-background border border-panel-border rounded-xl text-xs font-mono text-text-main focus:outline-none focus:ring-2 focus:ring-rose-500"
                  required
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-text-muted mb-1">
                  End Date ({daysCount} days tenure)
                </label>
                <input
                  type="date"
                  value={endDate}
                  min={startDate}
                  onChange={(e) => {
                    const newE = e.target.value;
                    setEndDate(newE);
                    if (newE) {
                      const d = computeDaysBetween(startDate, newE);
                      const rate = getStandardRate();
                      setAmount(d >= 28 && d <= 31 ? rate : Math.round((rate / 30) * d));
                    }
                  }}
                  className="w-full px-3 py-2 bg-background border border-panel-border rounded-xl text-xs font-mono text-text-main focus:outline-none focus:ring-2 focus:ring-rose-500"
                  required
                />
              </div>
            </div>

            {/* Amount Paid & Income Impact */}
            <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-xl p-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-extrabold text-emerald-800 dark:text-emerald-300">
                  Amount Paid (₹)
                </label>
                {amountDiff !== 0 && (
                  <span className={`text-[11px] font-bold px-2 py-0.5 rounded-md ${
                    amountDiff > 0
                      ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300"
                      : "bg-rose-500/20 text-rose-700 dark:text-rose-300"
                  }`}>
                    {amountDiff > 0 ? `+₹${amountDiff} Increase` : `-₹${Math.abs(amountDiff)} Decrease`}
                  </span>
                )}
              </div>

              <input
                type="number"
                value={amount}
                onChange={(e) => setAmount(Number(e.target.value))}
                className="w-full px-3.5 py-2 bg-card-bg border border-emerald-500/30 rounded-xl text-base font-black text-emerald-600 dark:text-emerald-400 font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500"
                required
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                <div>
                  <label className="block text-[10px] font-bold text-text-muted mb-1">
                    Standard / Expected Fee (₹)
                  </label>
                  <input
                    type="number"
                    value={expectedAmount}
                    onChange={(e) => setExpectedAmount(Number(e.target.value))}
                    className="w-full px-3 py-1.5 bg-card-bg border border-panel-border rounded-lg text-xs font-mono text-text-main focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-text-muted mb-1">
                    Fee Note (Less / Extra Reason)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. ₹200 pending / advance / discount"
                    value={feeNote}
                    onChange={(e) => setFeeNote(e.target.value)}
                    className="w-full px-3 py-1.5 bg-card-bg border border-panel-border rounded-lg text-xs text-text-main placeholder-text-muted focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              {(() => {
                const variance = computeFeeVariance(amount, expectedAmount);
                if (!variance.hasVariance) return null;
                return (
                  <div
                    className={`text-[11px] font-bold px-2.5 py-1.5 rounded-lg border ${
                      variance.type === "less"
                        ? "bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30"
                        : "bg-sky-500/15 text-sky-800 dark:text-sky-300 border-sky-500/30"
                    }`}
                  >
                    {variance.type === "less"
                      ? `⚠️ Short / Pending Balance: ₹${variance.absDiff} (Paid ₹${amount} of ₹${expectedAmount})`
                      : `✨ Extra / Advance Paid: +₹${variance.absDiff} (Paid ₹${amount} vs ₹${expectedAmount})`}
                  </div>
                );
              })()}

              <p className="text-[11px] text-emerald-800/80 dark:text-emerald-300/80">
                💰 <strong>Income Impact:</strong> Saving will update this receipt from ₹{receipt.amount_paid} to ₹{amount}. Your daily and monthly revenue will automatically reflect the change.
              </p>
            </div>

            {/* Payment Mode Selector */}
            <div className="bg-background border border-panel-border rounded-xl p-3.5 space-y-2">
              <label className="block text-xs font-bold text-foreground flex items-center justify-between">
                <span>💳 Payment Mode</span>
                <span className="text-[10px] text-text-muted font-normal">Switch payment method</span>
              </label>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setPaymentMode("cash")}
                  className={`py-2 px-3 rounded-lg border text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                    paymentMode === "cash"
                      ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-500/40 ring-1 ring-emerald-500/30"
                      : "bg-input-bg border-panel-border text-text-muted hover:text-foreground"
                  }`}
                >
                  <span>💵</span> Cash Mode
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMode("online")}
                  className={`py-2 px-3 rounded-lg border text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                    paymentMode === "online"
                      ? "bg-blue-500/20 text-blue-700 dark:text-blue-300 border-blue-500/40 ring-1 ring-blue-500/30"
                      : "bg-input-bg border-panel-border text-text-muted hover:text-foreground"
                  }`}
                >
                  <span>📱</span> Online (UPI)
                </button>
              </div>
            </div>

            {/* Modal Actions */}
            <div className="flex flex-col gap-2 pt-2">
              <div className="flex gap-2 justify-end">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-semibold rounded-xl border border-panel-border bg-card-bg hover:bg-neutral-100 dark:hover:bg-neutral-800 transition cursor-pointer"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={saving || deleting || vacating || Boolean(idConflict)}
                  className="px-5 py-2 text-xs font-bold rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white transition cursor-pointer disabled:opacity-50 shadow-sm"
                >
                  {saving ? "Saving Changes..." : "💾 Save Changes & Update Income"}
                </button>
              </div>

              {/* Danger Zone: Early Vacate or Cancel & Delete */}
              <div className="border-t border-panel-border/50 pt-3 mt-1 flex items-center justify-between flex-wrap gap-2 text-xs">
                <button
                  type="button"
                  onClick={handleVacateEarly}
                  disabled={saving || deleting || vacating}
                  className="text-amber-600 dark:text-amber-400 hover:underline font-semibold cursor-pointer disabled:opacity-50"
                  title="Frees seat immediately while keeping the payment record"
                >
                  {vacating ? "Vacating..." : "🚪 Vacate Seat Early"}
                </button>

                <button
                  type="button"
                  onClick={handleDeleteReceipt}
                  disabled={saving || deleting || vacating}
                  className="text-rose-600 dark:text-rose-400 hover:underline font-bold cursor-pointer disabled:opacity-50"
                  title="Permanently removes receipt and deducts fee from income"
                >
                  {deleting ? "Deleting..." : "🗑️ Cancel & Delete Receipt"}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );

  if (typeof document !== "undefined") {
    return createPortal(modalContent, document.body);
  }
  return modalContent;
}
