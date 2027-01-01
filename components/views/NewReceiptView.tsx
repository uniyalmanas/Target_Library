"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import { ShiftConfig, SectionConfig, WebsiteConfig, PremiumSeatTier } from "@/lib/types";
import { DEFAULT_SHIFTS } from "@/lib/tenant";
import { fetchLibrarySettingsCached } from "@/lib/clientTenantCache";
import { computeFeeVariance } from "@/lib/feeVariance";
import { getStoredSession } from "@/lib/auth";
import { getShiftDisplayLabel, sortShiftsChronologically, getShiftNameWithTiming } from "@/lib/shifts";
import { computeEndDate, computeDaysBetween, getTodayIST, computeCalendarMonthEnd, computeCustomDaysEnd } from "@/lib/dates";
import { receiptAbsoluteUrl } from "@/lib/publicReceiptUrl";
import { compressImageToDataUrl } from "@/lib/imageCompress";
import { resolvePremiumSeatForNumber } from "@/lib/premiumSeats";

export function NewReceiptForm({ tenantSlug }: { tenantSlug?: string }) {
  const params = useSearchParams();
  const router = useRouter();
  const slug = tenantSlug || params.get("slug") || "target-library";
  
  // Parse presets from URL (if coming from Renew flow)
  const presetSeat = params.get("seat_number") || "";
  const presetStudentId = params.get("student_id") || "";
  const presetSubscriptionType = params.get("subscription_type") as "full_day" | "half_day" | null;
  const presetShiftType = params.get("shift_type") || "";
  const presetHasSheet = params.get("has_sheet") === "true";
  const presetAmount = params.get("amount") ? Number(params.get("amount")) : null;
  const presetStartDate = params.get("start_date") || "";
  const presetMode = params.get("mode") === "floating" ? "floating" : "fixed";
  const [allocationMode, setAllocationMode] = useState<"fixed" | "floating">(presetMode);
  const [existingStudentId, setExistingStudentId] = useState(presetStudentId);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [phoneMatches, setPhoneMatches] = useState<{ student_id: number; name: string; phone?: string | null }[]>([]);
  const [allowFamilyPhone, setAllowFamilyPhone] = useState(false);
  const [aadharNo, setAadharNo] = useState("");
  const [aadharImage, setAadharImage] = useState<string | null>(null);
  const [seatNumber, setSeatNumber] = useState(presetSeat);
  const [sectionsConfig, setSectionsConfig] = useState<SectionConfig[]>([]);
  const [selectedHallId, setSelectedHallId] = useState<string>("");
  const [shiftsConfig, setShiftsConfig] = useState<ShiftConfig[]>(DEFAULT_SHIFTS);
  const [subscriptionType, setSubscriptionType] = useState<"full_day" | "half_day">(
    presetSubscriptionType || "full_day"
  );
  const [shiftType, setShiftType] = useState<string>(
    (presetShiftType as string) || "shift_1"
  );
  const [hasSheet, setHasSheet] = useState(presetHasSheet);
  const [amount, setAmount] = useState<number>(() => {
    if (presetAmount !== null) return presetAmount;
    return presetHasSheet ? 1200 : 900;
  });
  const [priceProtectionEnabled, setPriceProtectionEnabled] = useState<boolean>(true);
  const [websiteConfig, setWebsiteConfig] = useState<WebsiteConfig | null>(null);
  const [markSeatPremium, setMarkSeatPremium] = useState<boolean>(false);
  const [premiumSeatName, setPremiumSeatName] = useState<string>("Premium Seat");
  const [premiumSeatPrice, setPremiumSeatPrice] = useState<number>(1500);
  const [previousReceiptInfo, setPreviousReceiptInfo] = useState<{
    amount_paid: number;
    shift_type?: string | null;
    subscription_type?: string;
    has_sheet?: boolean;
    end_date?: string;
  } | null>(null);

  // Fetch library shifts and pricing dynamically from settings
  useEffect(() => {
    fetchLibrarySettingsCached(slug)
      .then((data) => {
        if (data?.settings?.price_protection_enabled !== undefined) {
          setPriceProtectionEnabled(Boolean(data.settings.price_protection_enabled));
        }
        if (data?.settings?.website_config && typeof data.settings.website_config === "object") {
          setWebsiteConfig(data.settings.website_config);
        }
        if (data?.settings?.shifts_config && data.settings.shifts_config.length > 0) {
          const sortedShifts = sortShiftsChronologically(data.settings.shifts_config);
          setShiftsConfig(sortedShifts);
          const halfShifts = sortedShifts.filter((s: ShiftConfig) => s.id !== "full_day");
          if (halfShifts.length > 0 && !presetShiftType) {
            setShiftType((prev) => (halfShifts.some((s: ShiftConfig) => s.id === prev) ? prev : halfShifts[0].id));
          }
        }
        let loadedSections: SectionConfig[] =
          Array.isArray(data?.settings?.sections_config) && data.settings.sections_config.length > 0
            ? data.settings.sections_config
            : [];
        if (loadedSections.length === 0 && typeof window !== "undefined") {
          try {
            const localSec = JSON.parse(localStorage.getItem(`libraryos_sections_config_${slug}`) || "[]");
            if (Array.isArray(localSec) && localSec.length > 0) loadedSections = localSec;
          } catch {}
        }
        if (loadedSections.length > 0) {
          setSectionsConfig(loadedSections);
          const presetNum = Number(presetSeat);
          const matchedHall =
            Number.isFinite(presetNum) && presetNum > 0
              ? loadedSections.find((s) => presetNum >= s.from_seat && presetNum <= s.to_seat)
              : null;
          if (matchedHall) {
            setSelectedHallId(matchedHall.id);
            if (matchedHall.restart_numbering) {
              setSeatNumber(String(presetNum - matchedHall.from_seat + 1));
            }
          } else {
            setSelectedHallId((prev) => prev || loadedSections[0].id);
          }
        }
      })
      .catch(() => {});
  }, [slug, presetShiftType, presetSeat]);
  const [startDate, setStartDate] = useState(
    presetStartDate || getTodayIST()
  );
  const [tenureMode, setTenureMode] = useState<"1_month" | "custom_days">("1_month");
  const [durationDays, setDurationDays] = useState<number>(() => {
    const s = presetStartDate || getTodayIST();
    const end = computeCalendarMonthEnd(s, 1);
    return computeDaysBetween(s, end);
  });
  const [endDate, setEndDate] = useState<string>(() => {
    const s = presetStartDate || getTodayIST();
    return computeCalendarMonthEnd(s, 1);
  });
  const [paymentMode, setPaymentMode] = useState<"cash" | "online" | "split">("cash");
  const [cashSplit, setCashSplit] = useState<string>("0");
  const [onlineSplit, setOnlineSplit] = useState<string>("0");
  const [expectedAmount, setExpectedAmount] = useState<number>(600);
  const [feeNote, setFeeNote] = useState<string>("");
  
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [createdReceiptNo, setCreatedReceiptNo] = useState<number | null>(null);
  const [whatsappLink, setWhatsappLink] = useState<string | null>(null);
  const [sendingWhatsapp, setSendingWhatsapp] = useState(false);
  const [whatsappStatus, setWhatsappStatus] = useState<"idle" | "sending" | "sent" | "simulated" | "failed">("idle");

  // Live preview for existing members
  const [memberPreview, setMemberPreview] = useState<{
    name: string;
    phone: string | null;
    aadhar_no?: string | null;
  } | null>(null);
  const [activeSeatConflict, setActiveSeatConflict] = useState<{
    message: string;
    previous_seats: { receipt_no: number; seat_number: number; end_date: string }[];
  } | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [isInitialMount, setIsInitialMount] = useState(true);

  const getMonthlyBaseRate = (subType = subscriptionType, sType = shiftType, sheet = hasSheet) => {
    if (subType === "full_day") {
      const fullShift = shiftsConfig.find((s) => s.id === "full_day");
      if (fullShift) return sheet ? fullShift.sheet_price : fullShift.base_price;
      return sheet ? 1200 : 900;
    } else {
      const shift = shiftsConfig.find((s) => s.id === sType) || shiftsConfig.find((s) => s.id !== "full_day");
      if (shift) return sheet ? shift.sheet_price : shift.base_price;
      return sheet ? 900 : 600;
    }
  };

  // Skip amount auto-suggestion on mount if a preset amount was provided
  useEffect(() => {
    if (isInitialMount && presetAmount !== null) {
      setIsInitialMount(false);
      return;
    }
    if (allocationMode === "floating") {
      // Allow library owner to enter custom fee for floating admissions without auto-override
      return;
    }
    const monthlyRate = markSeatPremium && premiumSeatPrice > 0
      ? premiumSeatPrice
      : getMonthlyBaseRate();
    const calculatedRate =
      tenureMode === "custom_days"
        ? Math.round((monthlyRate / 30) * durationDays)
        : monthlyRate;
    setExpectedAmount(calculatedRate);
    setAmount(calculatedRate);
  }, [subscriptionType, shiftType, hasSheet, tenureMode, durationDays, shiftsConfig, allocationMode, markSeatPremium, premiumSeatPrice]);

  // Auto-detect if the entered seat is already marked Premium
  useEffect(() => {
    if (allocationMode !== "fixed" || !seatNumber) return;
    const rawInput = Number(seatNumber);
    if (!Number.isFinite(rawInput) || rawInput <= 0) return;
    const hall = sectionsConfig.find((s) => s.id === selectedHallId);
    const globalSeatNum = hall?.restart_numbering ? hall.from_seat + rawInput - 1 : rawInput;
    const matched = resolvePremiumSeatForNumber(globalSeatNum, websiteConfig, sectionsConfig);
    if (matched) {
      setMarkSeatPremium(true);
      setPremiumSeatName(matched.name || "Premium Seat");
      setPremiumSeatPrice(Number(matched.price) || 1500);
    }
  }, [allocationMode, seatNumber, selectedHallId, sectionsConfig, websiteConfig]);

  // Auto-detect existing member(s) / family members when a 10-digit phone number is entered
  useEffect(() => {
    if (phone.length !== 10) {
      setPhoneMatches([]);
      setAllowFamilyPhone(false);
      return;
    }
    const timer = setTimeout(() => {
      fetch(`/api/members?slug=${encodeURIComponent(slug)}&q=${encodeURIComponent(phone)}`)
        .then((r) => (r.ok ? r.json() : []))
        .then((list) => {
          if (!Array.isArray(list)) return;
          const matches = list.filter(
            (m: { phone?: string | null }) =>
              (m.phone || "").replace(/\D/g, "").slice(-10) === phone
          );
          setPhoneMatches(matches);
          if (matches.length === 1 && !existingStudentId && !allowFamilyPhone) {
            setExistingStudentId(String(matches[0].student_id));
          }
        })
        .catch(() => {});
    }, 250);
    return () => clearTimeout(timer);
  }, [phone, existingStudentId, allowFamilyPhone, slug]);

  // Fetch member preview when existing student ID is typed/passed
  useEffect(() => {
    if (!existingStudentId) {
      setMemberPreview(null);
      setPreviousReceiptInfo(null);
      return;
    }
    const delayDebounceFn = setTimeout(() => {
      setLoadingPreview(true);
      fetch(`/api/members/${existingStudentId}?slug=${encodeURIComponent(slug)}`)
        .then((r) => {
          if (r.ok) return r.json();
          throw new Error("Not found");
        })
        .then((data) => {
          if (data.member) {
            setMemberPreview({
              name: data.member.name,
              phone: data.member.phone,
              aadhar_no: data.member.aadhar_no || null,
            });
            setName(data.member.name || "");
            setPhone(data.member.phone || "");
            if (data.member.aadhar_no) {
              setAadharNo(data.member.aadhar_no);
            }

            // Also query previous receipts for renewal price protection intelligence
            fetch(`/api/receipts?student_id=${existingStudentId}&slug=${encodeURIComponent(slug)}`)
              .then((r) => (r.ok ? r.json() : []))
              .then((receipts) => {
                if (Array.isArray(receipts) && receipts.length > 0) {
                  const latest = receipts[0];
                  setPreviousReceiptInfo({
                    amount_paid: latest.amount_paid,
                    shift_type: latest.shift_type,
                    subscription_type: latest.subscription_type,
                    has_sheet: latest.has_sheet,
                    end_date: latest.end_date,
                  });
                } else {
                  setPreviousReceiptInfo(null);
                }
              })
              .catch(() => setPreviousReceiptInfo(null));
          } else {
            setMemberPreview(null);
            setPreviousReceiptInfo(null);
          }
          setLoadingPreview(false);
        })
        .catch(() => {
          setMemberPreview(null);
          setPreviousReceiptInfo(null);
          setLoadingPreview(false);
        });
    }, 300);

    return () => clearTimeout(delayDebounceFn);
  }, [existingStudentId, slug]);

  function getCachedSeatId(seat_number: string): number | null {
    if (typeof window !== "undefined") {
      try {
        const cached = localStorage.getItem(`libraryos_cached_seats_${slug}`);
        if (cached) {
          const parsed = JSON.parse(cached);
          const found = (parsed?.seats || []).find(
            (s: any) => s.seat_number?.toString() === seat_number.toString()
          );
          if (found) return found.seat_id;
        }
      } catch {}
    }
    return null;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    await submitReceipt();
  }

  async function submitReceipt(opts?: { vacatePreviousSeat?: boolean; keepPreviousSeat?: boolean }) {
    setSubmitting(true);
    setResult(null);
    setActiveSeatConflict(null);
    setWhatsappStatus("idle");
    setWhatsappLink(null);

    const isFloating = allocationMode === "floating";
    const selectedHall = sectionsConfig.find((s) => s.id === selectedHallId) || null;
    const rawSeatNum = Number(seatNumber);
    let actualSeatNum = rawSeatNum;

    if (!isFloating && selectedHall) {
      if (selectedHall.restart_numbering) {
        const maxHallSeat = selectedHall.to_seat - selectedHall.from_seat + 1;
        if (!Number.isInteger(rawSeatNum) || rawSeatNum < 1 || rawSeatNum > maxHallSeat) {
          setResult({
            ok: false,
            message: `Seat number for ${selectedHall.name} must be between 1 and ${maxHallSeat}.`,
          });
          setSubmitting(false);
          return;
        }
        actualSeatNum = selectedHall.from_seat + rawSeatNum - 1;
      } else if (!Number.isInteger(rawSeatNum) || rawSeatNum < selectedHall.from_seat || rawSeatNum > selectedHall.to_seat) {
        setResult({
          ok: false,
          message: `Seat number for ${selectedHall.name} must be between ${selectedHall.from_seat} and ${selectedHall.to_seat}.`,
        });
        setSubmitting(false);
        return;
      }
    }

    const seat_id = isFloating ? null : getCachedSeatId(String(actualSeatNum));

    const trimmedName = (name || memberPreview?.name || "").trim();
    if (!trimmedName) {
      setResult({ ok: false, message: "Please enter Student Full Name." });
      setSubmitting(false);
      return;
    }

    const cleanPhone = (phone || memberPreview?.phone || "").replace(/\D/g, "");
    if (cleanPhone && cleanPhone.length !== 10) {
      setResult({ ok: false, message: "WhatsApp phone number must be exactly 10 digits." });
      setSubmitting(false);
      return;
    }

    if (paymentMode === "split") {
      const cAmt = Number(cashSplit) || 0;
      const oAmt = Number(onlineSplit) || 0;
      if (cAmt < 0 || oAmt < 0 || Math.round(cAmt + oAmt) !== Math.round(Number(amount))) {
        setResult({
          ok: false,
          message: `Split payment Cash (₹${cAmt}) + UPI (₹${oAmt}) must equal Total Fee (₹${amount}).`,
        });
        setSubmitting(false);
        return;
      }
    }

    const payload: any = {
      is_floating: isFloating,
      subscription_type: isFloating ? "half_day" : subscriptionType,
      shift_type: isFloating ? "floating" : (subscriptionType === "half_day" ? shiftType : null),
      has_sheet: isFloating ? false : hasSheet,
      amount_paid: Number(amount),
      expected_amount: !isFloating && expectedAmount > 0 ? Number(expectedAmount) : Number(amount),
      fee_note: feeNote.trim() || null,
      payment_mode: paymentMode,
      ...(paymentMode === "split"
        ? { cash_amount: Number(cashSplit) || 0, online_amount: Number(onlineSplit) || 0 }
        : {}),
      start_date: startDate,
      end_date: endDate,
      slug,
      name: trimmedName,
      phone: cleanPhone || null,
      aadhar_no: (aadharNo || memberPreview?.aadhar_no || "").trim() || null,
      aadhar_image: aadharImage || null,
      allow_family_phone: allowFamilyPhone,
      vacate_previous_seat: Boolean(opts?.vacatePreviousSeat),
      keep_previous_seat: Boolean(opts?.keepPreviousSeat),
    };

    if (!isFloating) {
      if (seat_id) payload.seat_id = seat_id;
      payload.seat_number = actualSeatNum;
    }

    if (existingStudentId && existingStudentId.trim()) {
      payload.student_id = Number(existingStudentId.trim());
    }

    const session = getStoredSession();
    const reqHeaders: Record<string, string> = { "Content-Type": "application/json" };
    if (session?.token) {
      reqHeaders["Authorization"] = `Bearer ${session.token}`;
    }

    const res = await fetch("/api/receipts", {
      method: "POST",
      headers: reqHeaders,
      body: JSON.stringify(payload),
    });

    const data = await res.json();
    setSubmitting(false);

    if (!res.ok) {
      if (res.status === 409 && data.code === "STUDENT_HAS_ACTIVE_SEAT") {
        setActiveSeatConflict({
          message: data.error,
          previous_seats: data.previous_seats || [],
        });
      }
      setResult({ ok: false, message: data.error || "Failed to create receipt" });
      return;
    }

    // Resolve library branding (check localStorage first for instant 0ms access)
    let library: any = null;
    if (typeof window !== "undefined") {
      try {
        const cached = localStorage.getItem(`libraryos_cached_info_${slug}`);
        if (cached) {
          const parsed = JSON.parse(cached);
          library = parsed?.library;
        }
      } catch {}
    }
    if (!library) {
      try {
        const libRes = await fetch(`/api/libraries/${encodeURIComponent(slug)}/settings`);
        if (libRes.ok) {
          const libData = await libRes.json();
          library = libData.library;
        }
      } catch {}
    }

    const actualEndDate = endDate || computeCalendarMonthEnd(startDate, 1);
    const shiftLabel = isFloating
      ? "Floating Pass (Daily Vacancy Access)"
      : getShiftDisplayLabel(shiftType, subscriptionType, shiftsConfig);

    const seatDisplayMsg = isFloating
      ? "Floating / Daily Vacancy Access (No Fixed Desk)"
      : selectedHall?.restart_numbering
      ? `${selectedHall.name} - Seat ${seatNumber}`
      : `seat ${seatNumber}`;

    setCreatedReceiptNo(data.receipt.receipt_no);
    setResult({
      ok: true,
      message: `Receipt #${data.receipt.receipt_no} created for member #${data.student_id} (${seatDisplayMsg}) for ${durationDays} days (valid until ${actualEndDate}).`,
    });

    // If marked as Premium Seat during onboarding, persist this seat in website_config.premium_seats
    if (!isFloating && markSeatPremium && Number(premiumSeatPrice) > 0 && seatNumber) {
      const rawNum = Number(seatNumber);
      const globalSeat = selectedHall?.restart_numbering
        ? selectedHall.from_seat + rawNum - 1
        : rawNum;
      const existingMatched = resolvePremiumSeatForNumber(globalSeat, websiteConfig, sectionsConfig);
      const trimmedTierName = premiumSeatName.trim() || "Premium Seat";
      const targetPrice = Number(premiumSeatPrice);

      if (
        !existingMatched ||
        Number(existingMatched.price) !== targetPrice ||
        existingMatched.name.trim() !== trimmedTierName
      ) {
        try {
          const seatLabelSpec = selectedHall
            ? `${selectedHall.name.trim()} (${selectedHall.restart_numbering ? rawNum : globalSeat})`
            : `Seat ${globalSeat}`;
          const prevList: PremiumSeatTier[] = Array.isArray(websiteConfig?.premium_seats)
            ? websiteConfig.premium_seats
            : [];
          const nextTier: PremiumSeatTier = {
            id: `prem-${globalSeat}-${Date.now()}`,
            name: trimmedTierName,
            seat_range: seatLabelSpec,
            price: targetPrice,
            badge: "Premium Seat",
          };
          const nextWebsiteConfig: WebsiteConfig = {
            ...(websiteConfig || {}),
            show_premium_seats: true,
            premium_seats: [...prevList, nextTier],
          };
          await fetch(`/api/libraries/${encodeURIComponent(slug)}/settings`, {
            method: "PUT",
            headers: reqHeaders,
            body: JSON.stringify({ website_config: nextWebsiteConfig }),
          });
          setWebsiteConfig(nextWebsiteConfig);
          if (typeof window !== "undefined") {
            try {
              localStorage.setItem(`libraryos_settings_updated_at_${slug}`, String(Date.now()));
              window.dispatchEvent(new Event("library-settings-updated"));
            } catch {}
          }
        } catch {
          // Non-fatal: receipt is already created
        }
      }
    }

    const activeName = trimmedName;
    const activePhone = (phone || memberPreview?.phone || "").trim();

    if (activePhone) {
      setSendingWhatsapp(true);
      setWhatsappStatus("sending");
      try {
        const waRes = await fetch("/api/send-whatsapp", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ receipt_no: data.receipt.receipt_no, slug }),
        });
        const waData = await waRes.json();
        if (waRes.ok && waData.success) {
          if (waData.wa_url) {
            setWhatsappLink(waData.wa_url);
          }
          setWhatsappStatus(waData.live ? "sent" : "simulated");
        } else {
          setWhatsappStatus("failed");
          console.error("Auto WhatsApp failed:", waData.error);
          const digitalPassUrl = receiptAbsoluteUrl(data.receipt.receipt_no);
          const paymentModeLabel = paymentMode === "online" ? "Online (UPI)" : "Cash";
          const seatNoText = isFloating
            ? "Floating / Flexible (Daily Seating on Vacant Desks)"
            : selectedHall?.restart_numbering
            ? `${selectedHall.name.trim()} • Seat #${seatNumber}`
            : seatNumber;
          const text = `${library?.name || "Library Workspace"}\nReceipt No: ${data.receipt.receipt_no}\nName: ${activeName}\nSeat No: ${seatNoText}\nType: ${shiftLabel}\nSheet: ${hasSheet && !isFloating ? "Yes" : "No"}\nAmount: Rs ${amount}\nPayment Mode: ${paymentModeLabel}\nDate: ${startDate}\nValid till: ${actualEndDate}\nDigital Pass & Invoice: ${digitalPassUrl}`;
          const digits = activePhone.replace(/\D/g, "");
          const withCountryCode = digits.length === 10 ? `91${digits}` : digits;
          setWhatsappLink(`https://wa.me/${withCountryCode}?text=${encodeURIComponent(text)}`);
        }
      } catch (err) {
        setWhatsappStatus("failed");
        console.error("Auto WhatsApp error:", err);
        const digitalPassUrl = receiptAbsoluteUrl(data.receipt.receipt_no);
        const paymentModeLabel = paymentMode === "online" ? "Online (UPI)" : "Cash";
        const seatNoText = isFloating ? "Floating / Flexible (Daily Seating on Vacant Desks)" : seatNumber;
        const text = `${library?.name || "Library Workspace"}\nReceipt No: ${data.receipt.receipt_no}\nName: ${activeName}\nSeat No: ${seatNoText}\nType: ${shiftLabel}\nSheet: ${hasSheet && !isFloating ? "Yes" : "No"}\nAmount: Rs ${amount}\nPayment Mode: ${paymentModeLabel}\nDate: ${startDate}\nValid till: ${actualEndDate}\nDigital Pass & Invoice: ${digitalPassUrl}`;
        const digits = activePhone.replace(/\D/g, "");
        const withCountryCode = digits.length === 10 ? `91${digits}` : digits;
        setWhatsappLink(`https://wa.me/${withCountryCode}?text=${encodeURIComponent(text)}`);
      } finally {
        setSendingWhatsapp(false);
      }
    }

    setName("");
    setPhone("");
    setAadharNo("");
    setAadharImage(null);
    setExistingStudentId("");
    setSeatNumber("");
    setMemberPreview(null);
    setPhoneMatches([]);
    setAllowFamilyPhone(false);
  }

  return (
    <div className="max-w-2xl mx-auto px-4 py-8">
      <div className="bg-panel-bg border border-panel-border rounded-2xl p-6 sm:p-8 backdrop-blur-md shadow-xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-bl from-rose-500/10 to-transparent pointer-events-none rounded-bl-full" />
        
        <div className="mb-6">
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500 shadow-[0_0_10px_rgba(244,63,94,0.5)]" />
            Walk-in Admission &amp; Billing
          </h1>
          <p className="text-xs text-text-muted mt-1">
            Generate official fees invoice, reserve desk space, and issue instant digital entry pass.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="border border-panel-border/80 bg-background/50 p-4 rounded-xl space-y-3">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-bold text-foreground">
                Student / Member ID (Optional)
              </label>
              {loadingPreview && (
                <span className="text-[10px] text-text-muted animate-pulse">
                  Searching directory...
                </span>
              )}
            </div>

            <div className="relative">
              <input
                type="number"
                placeholder="Leave blank to auto-generate ID, or enter custom ID (e.g. 104)"
                value={existingStudentId}
                onChange={(e) => setExistingStudentId(e.target.value)}
                className="w-full bg-input-bg border border-input-border focus:border-rose-500/80 focus:ring-1 focus:ring-rose-500/30 rounded-lg px-3.5 py-2 text-sm text-foreground placeholder-text-muted transition-all duration-200 outline-none font-mono"
              />
              {existingStudentId && (
                <button
                  type="button"
                  onClick={() => {
                    setExistingStudentId("");
                    setMemberPreview(null);
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-semibold text-text-muted hover:text-rose-500 bg-panel-bg/80 px-2 py-0.5 rounded cursor-pointer transition"
                >
                  Clear ID
                </button>
              )}
            </div>

            {memberPreview && (
              <div className="bg-emerald-500/10 border border-emerald-500/25 rounded-lg p-3 text-xs space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 font-bold text-emerald-600 dark:text-emerald-400">
                    <span>✓</span> Existing Member Found: {memberPreview.name} (ID #{existingStudentId})
                  </div>
                </div>
                <div className="text-text-muted text-[11px] flex gap-3 flex-wrap">
                  {memberPreview.phone && <span>Phone: {memberPreview.phone}</span>}
                  {memberPreview.aadhar_no && <span>Aadhaar: •••• {memberPreview.aadhar_no.slice(-4)}</span>}
                </div>
                {(name.trim().toLowerCase() !== (memberPreview.name || "").trim().toLowerCase() ||
                  (memberPreview.phone && phone.replace(/\D/g, "") && phone.replace(/\D/g, "") !== memberPreview.phone.replace(/\D/g, ""))) && (
                  <div className="mt-1.5 p-2 rounded-md bg-amber-500/15 border border-amber-500/30 text-amber-800 dark:text-amber-300 text-[11px] flex items-center justify-between gap-2 flex-wrap">
                    <span>
                      ⚠️ ID <strong>#{existingStudentId}</strong> belongs to <strong>{memberPreview.name}</strong>. To register a different student, clear the ID first.
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setExistingStudentId("");
                        setMemberPreview(null);
                      }}
                      className="px-2 py-0.5 rounded bg-amber-600 text-white font-semibold hover:bg-amber-500 cursor-pointer"
                    >
                      Clear ID
                    </button>
                  </div>
                )}
              </div>
            )}

            {!memberPreview && existingStudentId && !loadingPreview && (
              <div className="bg-blue-500/10 border border-blue-500/25 rounded-lg p-2.5 text-xs text-blue-700 dark:text-blue-300">
                <span>
                  ℹ️ New Member ID <strong>#{existingStudentId}</strong>: This ID is available and will be assigned to this student. Please fill in their name and details below.
                </span>
              </div>
            )}

            {!existingStudentId && (
              <p className="text-[11px] text-text-muted">
                Leave blank to automatically assign the next sequential Member ID, or enter an ID from your library register.
              </p>
            )}
          </div>

          {/* Student Profile Information: ALWAYS VISIBLE */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-text-muted mb-1.5">Student Full Name *</label>
              <input
                required
                type="text"
                name="name"
                id="student_name"
                autoComplete="name"
                placeholder="e.g. Rahul Sharma"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full bg-input-bg border border-input-border focus:border-rose-500/80 focus:ring-1 focus:ring-rose-500/30 rounded-lg px-3.5 py-2.5 text-sm text-foreground placeholder-text-muted transition-all duration-200 outline-none"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-semibold text-text-muted">
                  WhatsApp Mobile Number *
                </label>
                <span className={`text-[10px] font-mono font-bold ${
                  phone.length === 10 ? "text-emerald-500" : "text-text-muted"
                }`}>
                  {phone.length}/10 digits
                </span>
              </div>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-mono text-text-muted pointer-events-none select-none font-bold">
                  +91
                </span>
                <input
                  type="tel"
                  name="phone"
                  id="student_phone"
                  autoComplete="tel"
                  inputMode="numeric"
                  maxLength={10}
                  pattern="[0-9]{10}"
                  placeholder="9876543210"
                  value={phone}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, "").slice(0, 10);
                    setPhone(digits);
                    setAllowFamilyPhone(false);
                  }}
                  className="w-full bg-input-bg border border-input-border focus:border-rose-500/80 focus:ring-1 focus:ring-rose-500/30 rounded-lg pl-12 pr-3.5 py-2.5 text-sm font-mono text-foreground placeholder-text-muted transition-all duration-200 outline-none"
                />
              </div>
              {phoneMatches.length > 0 && (
                <div className="mt-2 p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/25 text-xs space-y-1.5">
                  <div className="font-semibold text-amber-700 dark:text-amber-300">
                    {phoneMatches.length === 1
                      ? `Phone linked to #${phoneMatches[0].student_id} (${phoneMatches[0].name})`
                      : `${phoneMatches.length} family members share this phone:`}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {phoneMatches.map((m) => {
                      const isSelected = existingStudentId === String(m.student_id) && !allowFamilyPhone;
                      return (
                        <button
                          key={m.student_id}
                          type="button"
                          onClick={() => {
                            setAllowFamilyPhone(false);
                            setExistingStudentId(String(m.student_id));
                          }}
                          className={`px-2 py-1 rounded text-[11px] font-medium cursor-pointer transition border ${
                            isSelected
                              ? "bg-emerald-500/20 border-emerald-500/50 text-emerald-700 dark:text-emerald-300"
                              : "bg-panel-bg border-panel-border text-foreground hover:border-amber-500/50"
                          }`}
                        >
                          #{m.student_id} {m.name}
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => {
                        setExistingStudentId("");
                        setMemberPreview(null);
                        setName("");
                        setAadharNo("");
                        setAllowFamilyPhone(true);
                      }}
                      className={`px-2 py-1 rounded text-[11px] font-semibold cursor-pointer transition border ${
                        allowFamilyPhone
                          ? "bg-rose-500/20 border-rose-500/50 text-rose-600 dark:text-rose-300"
                          : "bg-panel-bg border-dashed border-rose-500/40 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10"
                      }`}
                    >
                      + New Family Member (Same Phone)
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-text-muted mb-1.5">Aadhaar Card Number (Optional)</label>
                <input
                  type="text"
                  name="aadhar"
                  id="student_aadhar"
                  autoComplete="off"
                  inputMode="numeric"
                  maxLength={14}
                  placeholder="e.g. 1234 5678 9012"
                  value={aadharNo}
                  onChange={(e) => {
                    const raw = e.target.value.replace(/\D/g, "").slice(0, 12);
                    const formatted = raw.replace(/(\d{4})(?=\d)/g, "$1 ");
                    setAadharNo(formatted);
                  }}
                  className="w-full bg-input-bg border border-input-border focus:border-rose-500/80 focus:ring-1 focus:ring-rose-500/30 rounded-lg px-3.5 py-2.5 text-sm font-mono text-foreground placeholder-text-muted transition-all duration-200 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-text-muted mb-1.5">Aadhaar Card Image (Optional)</label>
                {aadharImage ? (
                  <div className="flex items-center gap-3 p-2 rounded-lg bg-input-bg border border-emerald-500/40">
                    <img src={aadharImage} alt="Aadhaar preview" className="w-12 h-8 object-cover rounded border border-panel-border shrink-0" />
                    <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 truncate flex-1">Aadhaar attached</span>
                    <button
                      type="button"
                      onClick={() => setAadharImage(null)}
                      className="text-xs font-bold text-rose-500 hover:underline cursor-pointer shrink-0"
                    >
                      Remove
                    </button>
                  </div>
                ) : (
                  <label className="w-full flex items-center justify-center gap-2 bg-input-bg border border-dashed border-input-border hover:border-rose-500/60 rounded-lg px-3.5 py-2.5 text-xs font-semibold text-text-muted hover:text-foreground cursor-pointer transition">
                    <span>🪪 Upload Aadhaar Photo</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        try {
                          const dataUrl = await compressImageToDataUrl(file);
                          setAadharImage(dataUrl);
                        } catch (err: unknown) {
                          setResult({ ok: false, message: err instanceof Error ? err.message : "Failed to load Aadhaar image" });
                        }
                        e.target.value = "";
                      }}
                    />
                  </label>
                )}
              </div>
            </div>
          </div>

          {/* Allocation Mode: Fixed Desk vs Floating / Daily Vacancy */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-foreground uppercase tracking-wider">
              Admission Seating Allocation
            </label>
            <div className="grid grid-cols-2 gap-2 p-1 bg-neutral-500/10 rounded-2xl border border-panel-border text-xs">
              <button
                type="button"
                onClick={() => setAllocationMode("fixed")}
                className={`py-2.5 px-3 rounded-xl font-extrabold transition flex items-center justify-center gap-2 cursor-pointer ${
                  allocationMode === "fixed"
                    ? "bg-card-bg text-rose-600 dark:text-rose-400 shadow-sm border border-panel-border"
                    : "text-text-muted hover:text-text-main"
                }`}
              >
                <span>🪑</span> Fixed Physical Desk
              </button>
              <button
                type="button"
                onClick={() => setAllocationMode("floating")}
                className={`py-2.5 px-3 rounded-xl font-extrabold transition flex items-center justify-center gap-2 cursor-pointer ${
                  allocationMode === "floating"
                    ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/20"
                    : "text-text-muted hover:text-text-main"
                }`}
              >
                <span>🌐</span> Floating / Daily Vacancy
              </button>
            </div>
          </div>

          {allocationMode === "fixed" ? (
            <>
              <div className={sectionsConfig.length > 0 ? "grid grid-cols-1 sm:grid-cols-2 gap-4" : ""}>
                {sectionsConfig.length > 0 && (
                  <div>
                    <label className="block text-xs font-semibold text-text-muted mb-1.5">
                      Classroom / Hall *
                    </label>
                    <select
                      value={selectedHallId}
                      onChange={(e) => setSelectedHallId(e.target.value)}
                      className="w-full bg-input-bg border border-input-border focus:border-rose-500/80 focus:ring-1 focus:ring-rose-500/30 rounded-lg px-3.5 py-2.5 text-sm text-foreground transition-all duration-200 outline-none font-semibold"
                    >
                      {sectionsConfig.map((sec) => {
                        const count = Math.max(1, sec.to_seat - sec.from_seat + 1);
                        return (
                          <option key={sec.id} value={sec.id}>
                            {sec.name} ({sec.restart_numbering ? `Seats 1–${count}` : `Seats ${sec.from_seat}–${sec.to_seat}`})
                          </option>
                        );
                      })}
                    </select>
                  </div>
                )}
                <div>
                  <label className="block text-xs font-semibold text-text-muted mb-1.5">Assigned Seat Number *</label>
                  <input
                    required
                    type="number"
                    min={1}
                    placeholder="e.g. 24"
                    value={seatNumber}
                    onChange={(e) => setSeatNumber(e.target.value)}
                    className="w-full bg-input-bg border border-input-border focus:border-rose-500/80 focus:ring-1 focus:ring-rose-500/30 rounded-lg px-3.5 py-2.5 text-sm text-foreground placeholder-text-muted transition-all duration-200 outline-none font-mono"
                  />
                  {(() => {
                    const hall = sectionsConfig.find((s) => s.id === selectedHallId);
                    if (!hall || !seatNumber) return null;
                    const maxInHall = hall.to_seat - hall.from_seat + 1;
                    const num = Number(seatNumber);
                    const actual = hall.restart_numbering ? hall.from_seat + num - 1 : num;
                    return (
                      <p className="text-[11px] text-text-muted mt-1">
                        {hall.name} • Seat #{seatNumber}
                        {hall.restart_numbering && num >= 1 && num <= maxInHall ? ` (Desk #${actual})` : ""}
                      </p>
                    );
                  })()}
                </div>
              </div>

              {/* Premium Seat Section during Student Onboarding */}
              <div className="p-3.5 rounded-xl border border-amber-500/25 bg-amber-500/5 space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <label className="flex items-center gap-2 text-xs font-bold text-foreground cursor-pointer">
                    <input
                      type="checkbox"
                      checked={markSeatPremium}
                      onChange={(e) => setMarkSeatPremium(e.target.checked)}
                      className="rounded accent-amber-500"
                    />
                    <span>⭐ Premium Seat</span>
                  </label>
                  <span className="text-[11px] text-amber-700 dark:text-amber-300 font-semibold">
                    Shows ★ on desk board &amp; applies premium rate everywhere
                  </span>
                </div>

                {markSeatPremium && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                    <div>
                      <label className="block text-[11px] font-semibold text-text-muted mb-1">
                        Premium Label
                      </label>
                      <input
                        type="text"
                        value={premiumSeatName}
                        onChange={(e) => setPremiumSeatName(e.target.value)}
                        placeholder="e.g. Premium Seat / VIP Cabin"
                        className="w-full bg-input-bg border border-input-border rounded-lg px-3 py-2 text-xs text-foreground outline-none focus:border-amber-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-text-muted mb-1">
                        Premium Monthly Price (₹)
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={premiumSeatPrice || ""}
                        onChange={(e) => setPremiumSeatPrice(Number(e.target.value) || 0)}
                        placeholder="e.g. 1500"
                        className="w-full bg-input-bg border border-input-border rounded-lg px-3 py-2 text-xs text-foreground font-mono outline-none focus:border-amber-500"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-text-muted mb-1.5">Subscription Plan</label>
                  <select
                    value={subscriptionType}
                    onChange={(e) => setSubscriptionType(e.target.value as any)}
                    className="w-full bg-input-bg border border-input-border focus:border-rose-500/80 focus:ring-1 focus:ring-rose-500/30 rounded-lg px-3.5 py-2.5 text-sm text-foreground transition-all duration-200 outline-none"
                  >
                    <option value="full_day">
                      {(() => {
                        const full = shiftsConfig.find((s) => s.id === "full_day");
                        return full ? getShiftNameWithTiming(full) : "Full Day (6:00 AM - 12:00 AM)";
                      })()}
                    </option>
                    <option value="half_day">Half Day / Shifted</option>
                  </select>
                </div>

                {subscriptionType === "half_day" && (
                  <div>
                    <label className="block text-xs font-semibold text-text-muted mb-1.5">Shift Window</label>
                    <select
                      value={shiftType}
                      onChange={(e) => setShiftType(e.target.value)}
                      className="w-full bg-input-bg border border-input-border focus:border-rose-500/80 focus:ring-1 focus:ring-rose-500/30 rounded-lg px-3.5 py-2.5 text-sm text-foreground transition-all duration-200 outline-none"
                    >
                      {shiftsConfig
                        .filter((s) => s.id !== "full_day")
                        .map((s) => (
                          <option key={s.id} value={s.id}>
                            {getShiftNameWithTiming(s)} — ₹{s.base_price}/mo
                          </option>
                        ))}
                    </select>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-3 p-3 bg-neutral-500/5 border border-panel-border/80 rounded-xl">
                <input
                  type="checkbox"
                  id="sheet"
                  checked={hasSheet}
                  onChange={(e) => setHasSheet(e.target.checked)}
                  className="w-4 h-4 rounded text-rose-600 focus:ring-rose-500 border-panel-border bg-input-bg cursor-pointer"
                />
                <label htmlFor="sheet" className="text-xs text-text-main cursor-pointer select-none">
                  Include Personal Desk Sheet / Book Rest &amp; Pad (+₹300/mo)
                </label>
              </div>
            </>
          ) : (
            <div className="p-4 rounded-2xl bg-indigo-500/10 border border-indigo-500/25 space-y-2 text-xs">
              <div className="flex items-center gap-2 font-black text-indigo-700 dark:text-indigo-400">
                <span>🌐</span> Floating Admission (Daily Vacancy Access)
              </div>
              <p className="text-text-muted leading-relaxed">
                This student does not occupy any fixed desk on the seat matrix. When they arrive, the librarian can seat them on any vacant or temporarily absent seat for that session.
              </p>
              <div className="flex items-center gap-2 pt-1 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 flex-wrap">
                <span>✓ Permanent Student ID generated</span>
                <span>•</span>
                <span>✓ Zero Desk Collision</span>
                <span>•</span>
                <span>✓ 100% Fees Credited to Accounts</span>
              </div>
            </div>
          )}

          {/* Flexible Tenure & Start Date Configuration */}
          <div className="border border-panel-border/80 bg-background/50 p-4 rounded-xl space-y-4">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-bold text-foreground">
                Tenure &amp; Validity Configuration
              </label>
              <div className="flex bg-neutral-500/10 p-0.5 rounded-lg border border-panel-border text-[11px]">
                <button
                  type="button"
                  onClick={() => {
                    setTenureMode("1_month");
                    const end = computeCalendarMonthEnd(startDate, 1);
                    setEndDate(end);
                    setDurationDays(computeDaysBetween(startDate, end));
                  }}
                  className={`px-2.5 py-1 rounded-md font-semibold transition cursor-pointer ${
                    tenureMode === "1_month"
                      ? "bg-card-bg text-rose-600 dark:text-rose-400 shadow-xs"
                      : "text-text-muted hover:text-text-main"
                  }`}
                >
                  Standard 1 Month ({computeDaysBetween(startDate, computeCalendarMonthEnd(startDate, 1))}d)
                </button>
                <button
                  type="button"
                  onClick={() => setTenureMode("custom_days")}
                  className={`px-2.5 py-1 rounded-md font-semibold transition cursor-pointer ${
                    tenureMode === "custom_days"
                      ? "bg-card-bg text-rose-600 dark:text-rose-400 shadow-xs"
                      : "text-text-muted hover:text-text-main"
                  }`}
                >
                  Custom Days / Dates
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-text-muted mb-1.5">
                  Admission Start Date *
                </label>
                <input
                  required
                  type="date"
                  value={startDate}
                  onChange={(e) => {
                    const newS = e.target.value;
                    setStartDate(newS);
                    if (newS) {
                      if (tenureMode === "1_month") {
                        const newEnd = computeCalendarMonthEnd(newS, 1);
                        setEndDate(newEnd);
                        setDurationDays(computeDaysBetween(newS, newEnd));
                      } else {
                        const newEnd = computeCustomDaysEnd(newS, durationDays);
                        setEndDate(newEnd);
                      }
                    }
                  }}
                  className="w-full bg-input-bg border border-input-border focus:border-rose-500/80 focus:ring-1 focus:ring-rose-500/30 rounded-lg px-3.5 py-2.5 text-sm text-foreground transition-all duration-200 outline-none font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-text-muted mb-1.5">
                  Subscription Expiry Date *
                </label>
                <input
                  required
                  type="date"
                  value={endDate}
                  min={startDate}
                  onChange={(e) => {
                    const newE = e.target.value;
                    setEndDate(newE);
                    if (newE) {
                      const calculatedDays = computeDaysBetween(startDate, newE);
                      setDurationDays(calculatedDays);
                      setTenureMode("custom_days");
                    }
                  }}
                  className="w-full bg-input-bg border border-input-border focus:border-rose-500/80 focus:ring-1 focus:ring-rose-500/30 rounded-lg px-3.5 py-2.5 text-sm text-foreground transition-all duration-200 outline-none font-mono"
                />
              </div>
            </div>

            {tenureMode === "custom_days" && (
              <div className="space-y-2 pt-1 border-t border-panel-border/60">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-text-muted">Duration in Days:</span>
                  <span className="font-mono font-bold text-rose-600 dark:text-rose-400 text-sm">
                    {durationDays} Days
                  </span>
                </div>
                <div className="flex gap-2 flex-wrap">
                  {[7, 10, 15, 20, 30, 45, 60, 90].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => {
                        setDurationDays(d);
                        setEndDate(computeCustomDaysEnd(startDate, d));
                      }}
                      className={`text-xs px-2.5 py-1 rounded-lg border transition cursor-pointer font-medium ${
                        durationDays === d
                          ? "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30 font-bold"
                          : "bg-card-bg border-panel-border text-text-muted hover:text-text-main"
                      }`}
                    >
                      {d} Days
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Active Tenure Visual Pill */}
            <div className="bg-neutral-500/10 border border-panel-border/60 rounded-lg px-3 py-2 text-xs flex items-center justify-between flex-wrap gap-2 text-text-details">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                <span>
                  Seat Occupied: <strong className="text-text-main">{durationDays} Days</strong> ({startDate} &rarr; {endDate})
                  {tenureMode === "1_month" && (
                    <span className="ml-2 text-[10px] bg-rose-500/10 text-rose-600 dark:text-rose-400 font-semibold px-1.5 py-0.5 rounded border border-rose-500/20">
                      1 Calendar Month
                    </span>
                  )}
                </span>
              </div>
              <span className="text-[11px] text-text-muted">
                Turns <strong className="text-emerald-600 dark:text-emerald-400">Green (Free)</strong> on {computeEndDate(endDate, 1)}
              </span>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5 flex-wrap gap-1.5">
              <label className="block text-xs font-semibold text-text-muted">Amount Paid (₹)</label>
              <div className="flex items-center gap-1.5 flex-wrap">
                {allocationMode !== "floating" && expectedAmount > 0 && (
                  <span className="text-[10px] text-text-muted font-semibold bg-neutral-500/10 border border-panel-border px-2 py-0.5 rounded-md">
                    Standard: ₹{expectedAmount}
                  </span>
                )}
                {tenureMode === "custom_days" && (
                  <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-md">
                    Prorated for {durationDays} days
                  </span>
                )}
              </div>
            </div>
            <input
              type="number"
              value={amount}
              onChange={(e) => setAmount(Number(e.target.value))}
              className="w-full bg-input-bg border border-input-border focus:border-rose-500/80 focus:ring-1 focus:ring-rose-500/30 rounded-lg px-3.5 py-2.5 text-sm text-rose-600 dark:text-rose-400 placeholder-text-muted transition-all duration-200 outline-none font-semibold"
            />
            {(() => {
              const variance = allocationMode !== "floating" ? computeFeeVariance(amount, expectedAmount) : null;
              return (
                <>
                  <div className="flex items-center justify-between gap-2 mt-1.5 flex-wrap">
                    <p className="text-[10px] text-text-muted">Suggested amount auto-calculated &mdash; custom editable.</p>
                    {variance?.hasVariance && (
                      <span
                        className={`text-[10px] font-extrabold px-2 py-0.5 rounded-md border ${
                          variance.type === "less"
                            ? "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30"
                            : "bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30"
                        }`}
                      >
                        {variance.type === "less" ? `⚠️ ${variance.label}` : `✨ ${variance.label}`}
                      </span>
                    )}
                  </div>
                  {(variance?.hasVariance || feeNote.trim().length > 0) && (
                    <div className="mt-2.5 animate-in fade-in">
                      <label className="block text-[11px] font-semibold text-text-muted mb-1">
                        Fee Note / Reason (Optional)
                      </label>
                      <input
                        type="text"
                        placeholder={
                          variance?.type === "less"
                            ? `e.g. ₹${variance.absDiff} balance pending till next week / discount`
                            : `e.g. +₹${variance?.absDiff || 0} advance for next month`
                        }
                        value={feeNote}
                        onChange={(e) => setFeeNote(e.target.value)}
                        className="w-full bg-input-bg border border-input-border focus:border-rose-500/80 rounded-lg px-3 py-2 text-xs text-text-main placeholder-text-muted outline-none"
                      />
                    </div>
                  )}
                </>
              );
            })()}
          </div>

          {/* Payment Mode Selector */}
          <div className="bg-background border border-panel-border rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-foreground flex items-center gap-1.5">
                <span>💳</span> Payment Mode
              </label>
              <span className="text-[10px] text-text-muted font-medium">Record payment method</span>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <label
                onClick={() => setPaymentMode("cash")}
                className={`flex items-center justify-center gap-1.5 p-3 rounded-xl border text-xs font-bold cursor-pointer transition-all select-none ${
                  paymentMode === "cash"
                    ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40 shadow-xs ring-1 ring-emerald-500/30"
                    : "bg-input-bg border-input-border text-text-muted hover:text-foreground hover:bg-neutral-500/5"
                }`}
              >
                <input
                  type="radio"
                  name="payment_mode"
                  value="cash"
                  checked={paymentMode === "cash"}
                  onChange={() => setPaymentMode("cash")}
                  className="hidden"
                />
                <span className="text-base">💵</span>
                <span>Cash</span>
              </label>

              <label
                onClick={() => setPaymentMode("online")}
                className={`flex items-center justify-center gap-1.5 p-3 rounded-xl border text-xs font-bold cursor-pointer transition-all select-none ${
                  paymentMode === "online"
                    ? "bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/40 shadow-xs ring-1 ring-blue-500/30"
                    : "bg-input-bg border-input-border text-text-muted hover:text-foreground hover:bg-neutral-500/5"
                }`}
              >
                <input
                  type="radio"
                  name="payment_mode"
                  value="online"
                  checked={paymentMode === "online"}
                  onChange={() => setPaymentMode("online")}
                  className="hidden"
                />
                <span className="text-base">📱</span>
                <span>Online / UPI</span>
              </label>

              <label
                onClick={() => {
                  setPaymentMode("split");
                  const total = Number(amount) || 0;
                  const half = Math.floor(total / 2);
                  setCashSplit(String(half));
                  setOnlineSplit(String(Math.max(0, total - half)));
                }}
                className={`flex items-center justify-center gap-1.5 p-3 rounded-xl border text-xs font-bold cursor-pointer transition-all select-none ${
                  paymentMode === "split"
                    ? "bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/40 shadow-xs ring-1 ring-purple-500/30"
                    : "bg-input-bg border-input-border text-text-muted hover:text-foreground hover:bg-neutral-500/5"
                }`}
              >
                <input
                  type="radio"
                  name="payment_mode"
                  value="split"
                  checked={paymentMode === "split"}
                  onChange={() => setPaymentMode("split")}
                  className="hidden"
                />
                <span className="text-base">🔀</span>
                <span>Split</span>
              </label>
            </div>

            {paymentMode === "split" && (
              <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-purple-500/5 border border-purple-500/25 animate-in fade-in">
                <div>
                  <label className="block text-[11px] font-bold text-emerald-700 dark:text-emerald-300 mb-1">
                    💵 Cash Paid (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={amount}
                    value={cashSplit}
                    onChange={(e) => {
                      const val = e.target.value;
                      setCashSplit(val);
                      const num = Math.max(0, Number(val) || 0);
                      setOnlineSplit(String(Math.max(0, (Number(amount) || 0) - num)));
                    }}
                    className="w-full bg-input-bg border border-input-border focus:border-purple-500 rounded-lg px-3 py-2 text-xs font-mono font-bold text-foreground outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-blue-700 dark:text-blue-300 mb-1">
                    📱 UPI / Online Paid (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={amount}
                    value={onlineSplit}
                    onChange={(e) => {
                      const val = e.target.value;
                      setOnlineSplit(val);
                      const num = Math.max(0, Number(val) || 0);
                      setCashSplit(String(Math.max(0, (Number(amount) || 0) - num)));
                    }}
                    className="w-full bg-input-bg border border-input-border focus:border-purple-500 rounded-lg px-3 py-2 text-xs font-mono font-bold text-foreground outline-none"
                  />
                </div>
              </div>
            )}

            <p className="text-[10px] text-text-muted flex items-center gap-1.5">
              <span>ℹ️</span> Tracked for daily cash drawer reconciliation and printed student invoices.
            </p>
          </div>

          <div className="flex flex-col gap-3 pt-3">
            <button
              disabled={submitting}
              className="w-full bg-rose-600 hover:bg-rose-500 text-white font-semibold rounded-lg text-sm px-5 py-3 transition-all duration-200 hover:-translate-y-0.5 shadow-md shadow-rose-600/10 cursor-pointer disabled:opacity-50"
            >
              {submitting ? "Saving..." : "Create Receipt / Commit Booking"}
            </button>
          </div>
        </form>

        {result && (
          <div className={`mt-4 p-4 rounded-xl text-sm border flex flex-col gap-3 ${
            result.ok
              ? "bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border-emerald-500/25"
              : "bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/25"
          }`}>
            <div className="font-medium">{result.message}</div>
            {!result.ok && activeSeatConflict && (
              <div className="flex items-center gap-2 flex-wrap pt-1">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => submitReceipt({ vacatePreviousSeat: true })}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold text-xs transition cursor-pointer disabled:opacity-50"
                >
                  Vacate Old Seat &amp; Issue Receipt
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => submitReceipt({ keepPreviousSeat: true })}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-card-bg border border-panel-border hover:bg-neutral-100 dark:hover:bg-neutral-800 text-text-main font-semibold text-xs transition cursor-pointer disabled:opacity-50"
                >
                  Keep Both Seats
                </button>
              </div>
            )}
            {result.ok && createdReceiptNo && (
              <div className="flex items-center gap-2 flex-wrap pt-1">
                <Link
                  href={`/receipts/${createdReceiptNo}`}
                  target="_blank"
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs transition shadow-xs"
                >
                  🎟️ View Pass & Invoice
                </Link>
                <Link
                  href={`/l/${encodeURIComponent(slug)}/collections`}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-card-bg border border-panel-border hover:bg-neutral-100 dark:hover:bg-neutral-800 text-text-main font-semibold text-xs transition"
                >
                  💰 View Daily Fees Register
                </Link>
              </div>
            )}
          </div>
        )}

        {whatsappStatus !== "idle" && (
          <div className="mt-3 p-4 rounded-xl border text-xs flex flex-wrap items-center gap-3 bg-panel-bg border-panel-border transition-all">
            {whatsappStatus === "sending" && (
              <span className="text-text-muted flex items-center gap-2 animate-pulse font-medium">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-ping inline-block" />
                ⚡ Auto-sending WhatsApp receipt...
              </span>
            )}
            {whatsappStatus === "sent" && (
              <span className="text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1.5 bg-emerald-500/10 border border-emerald-500/20 px-3 py-1.5 rounded-lg">
                ✅ WhatsApp receipt sent directly to student!
              </span>
            )}
            {whatsappStatus === "simulated" && (
              <div className="flex flex-col gap-2 w-full">
                <span className="text-amber-600 dark:text-amber-400 font-medium flex items-center gap-1.5">
                  ⚠️ Background WhatsApp simulated (no UltraMsg credentials set in env).
                </span>
                {whatsappLink && (
                  <a
                    href={whatsappLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-block self-start bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-2.5 rounded-lg text-xs font-bold transition-all hover:-translate-y-0.5 shadow-md shadow-emerald-600/10 cursor-pointer"
                  >
                    📲 Open WhatsApp Manual Send
                  </a>
                )}
              </div>
            )}
            {whatsappStatus === "failed" && (
              <div className="flex flex-col gap-2 w-full">
                <span className="text-rose-600 dark:text-rose-400 font-semibold flex items-center gap-1.5">
                  ❌ Background WhatsApp dispatch failed.
                </span>
                {whatsappLink && (
                  <a
                    href={whatsappLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-block self-start bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-2.5 rounded-lg text-xs font-bold transition-all hover:-translate-y-0.5 shadow-md shadow-emerald-600/10 cursor-pointer"
                  >
                    📲 Send manually via WhatsApp Web
                  </a>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default function NewReceiptView({ tenantSlug }: { tenantSlug?: string }) {
  return (
    <Suspense fallback={<p>Loading...</p>}>
      <NewReceiptForm tenantSlug={tenantSlug} />
    </Suspense>
  );
}
