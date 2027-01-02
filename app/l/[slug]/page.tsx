"use client";
import { getTodayIST, computeEndDate } from "@/lib/dates";

import { useEffect, useState, use, useRef, useCallback } from "react";
import Link from "next/link";
import { Library, LibrarySettings, AdmissionRequest, SectionConfig } from "@/lib/types";
import { FALLBACK_TARGET_LIBRARY, FALLBACK_SETTINGS, DEMO_LIBRARY, DEMO_SETTINGS, isDemoSlug, DEFAULT_LIBRARY_SLUG, DEFAULT_SHIFTS, getLibraryAccessStatus, getDefaultSections } from "@/lib/tenant";
import { fetchLibrarySettingsCached } from "@/lib/clientTenantCache";
import { computeFeeVariance } from "@/lib/feeVariance";
import EditReceiptModal, { EditableReceipt } from "@/lib/EditReceiptModal";
import ThemeToggle from "@/lib/ThemeToggle";
import LibraryLogo from "@/lib/LibraryLogo";
import TenantAccessBarrier from "@/lib/TenantAccessBarrier";
import { getStoredSession, isSuperAdminAuthenticated, isOwnerAuthorizedForSlug } from "@/lib/auth";
import DynamicUpiModal from "@/lib/DynamicUpiModal";
import { formatSeatForWhatsApp, generateDueFeeWhatsAppMessage } from "@/lib/upi";
import { resolvePremiumSeatForNumber } from "@/lib/premiumSeats";
import { receiptAbsoluteUrl } from "@/lib/publicReceiptUrl";
import { getAvailableShiftsForSeat, getShiftDisplayLabel, sortShiftsChronologically, getShiftNameWithTiming, formatShiftTiming } from "@/lib/shifts";
import SubscriptionPaymentModal from "@/lib/SubscriptionPaymentModal";
import VacateConfirmModal, { VacateCandidateInfo } from "@/lib/VacateConfirmModal";
import StickyNotesBoard from "@/components/StickyNotesBoard";

interface MemberData {
  student_id: number;
  name: string;
  phone: string | null;
  aadhar_no?: string | null;
}

interface ReceiptData {
  receipt_no: number;
  student_id: number;
  subscription_type: "full_day" | "half_day";
  shift_type: string | null;
  has_sheet: boolean;
  amount_paid: number;
  expected_amount?: number | null;
  fee_note?: string | null;
  start_date: string;
  end_date: string;
  is_vacated?: boolean;
  is_overdue?: boolean;
  days_overdue?: number;
  member: MemberData | null;
}

interface SeatData {
  seat_id: number;
  seat_number: number;
  occupied: boolean;
  is_overdue?: boolean;
  has_due?: boolean;
  is_double_shift?: boolean;
  status?: string;
  can_accommodate_another?: boolean;
  available_shifts?: any[];
  receipts: ReceiptData[];
}

type SizePreset = "fit" | "compact" | "standard" | "large" | "custom";

export default function TenantDeskPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = use(params);

  const [library, setLibrary] = useState<Library>(() => {
    if (isDemoSlug(slug)) return DEMO_LIBRARY;
    if (typeof window !== "undefined") {
      try {
        const cached = localStorage.getItem(`libraryos_cached_info_${slug}`);
        if (cached) {
          const parsed = JSON.parse(cached);
          if (parsed?.library) return parsed.library;
        }
      } catch {}
    }
    if (slug === DEFAULT_LIBRARY_SLUG) return FALLBACK_TARGET_LIBRARY;
    return {
      id: `tenant-${slug}`,
      slug,
      name: slug.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
      city: "City",
      phone: "",
      address: "",
      logo_url: null,
      upi_id: "",
      upi_name: "",
      monthly_fee: 600,
      discount_code: null,
      is_lifetime_fixed: false,
      subscription_status: "trial",
      trial_ends_at: null,
      subscription_ends_at: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
  });
  const [settings, setSettings] = useState<LibrarySettings>(() => {
    if (isDemoSlug(slug)) return DEMO_SETTINGS;
    if (typeof window !== "undefined") {
      try {
        const cached = localStorage.getItem(`libraryos_cached_info_${slug}`);
        if (cached) {
          const parsed = JSON.parse(cached);
          if (parsed?.settings) return parsed.settings;
        }
      } catch {}
    }
    return FALLBACK_SETTINGS;
  });
  const [seats, setSeats] = useState<SeatData[]>(() => {
    if (typeof window !== "undefined") {
      try {
        const cached = localStorage.getItem(`libraryos_cached_seats_${slug}`);
        if (cached) {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed.seats) && parsed.seats.length > 0) {
            return parsed.seats;
          }
        }
      } catch {
        // ignore
      }
    }
    return [];
  });
  const [loading, setLoading] = useState(() => {
    if (typeof window !== "undefined") {
      try {
        const cached = localStorage.getItem(`libraryos_cached_seats_${slug}`);
        if (cached) return false;
      } catch {
        // ignore
      }
    }
    return true;
  });
  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [justReconnected, setJustReconnected] = useState<boolean>(false);
  const [selected, setSelected] = useState<SeatData | null>(null);
  const [vacating, setVacating] = useState<number | null>(null);
  const [vacateModalTarget, setVacateModalTarget] = useState<{ receiptNo: number; info: VacateCandidateInfo } | null>(null);
  const [editingReceipt, setEditingReceipt] = useState<EditableReceipt | null>(null);
  const [selectedUpiCandidate, setSelectedUpiCandidate] = useState<{
    receipt_no: number;
    student_id: number;
    student_name: string;
    student_phone: string | null;
    seat_number: number;
    shift_type: string | null;
    subscription_type: "full_day" | "half_day";
    amount_paid: number;
    end_date: string;
    days_overdue: number;
  } | null>(null);
  const [filterStatus, setFilterStatus] = useState<"all" | "double_shift" | "full_day" | "half_day" | "free" | "due">("all");

  // Seat Matrix Layout & Resizing States
  const [sizePreset, setSizePreset] = useState<SizePreset>("fit");
  const [tileSize, setTileSize] = useState<number>(44);
  const [computedCols, setComputedCols] = useState<number>(20);
  const [isWideLayout, setIsWideLayout] = useState<boolean>(true);
  const [seatUiStyle, setSeatUiStyle] = useState<"classic" | "cubicles" | "minimal" | "capsules">("classic");
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const matrixContainerRef = useRef<HTMLDivElement>(null);

  // Graceful entrance animation for seats when the app starts (runs once, zero flashing)
  const [isAppStarting, setIsAppStarting] = useState<boolean>(true);
  useEffect(() => {
    const timer = setTimeout(() => {
      setIsAppStarting(false);
    }, 700);
    return () => clearTimeout(timer);
  }, []);

  // Incoming Admission Requests (Method B Entrance QR)
  const [admissionRequests, setAdmissionRequests] = useState<AdmissionRequest[]>([]);
  const [approvingRequestId, setApprovingRequestId] = useState<string | null>(null);
  const [selectedSeatForApproval, setSelectedSeatForApproval] = useState<Record<string, number>>({});
  const [approvalFeedback, setApprovalFeedback] = useState<{ id: string; message: string; receiptNo?: number } | null>(null);

  // Floating / Flexible Students (Daily Vacancy Access)
  const [floatingStudents, setFloatingStudents] = useState<any[]>(() => {
    if (typeof window !== "undefined") {
      try {
        const cached = localStorage.getItem(`libraryos_cached_floating_${slug}`);
        if (cached) {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed)) return parsed;
        }
      } catch {}
    }
    return [];
  });
  const [showFloatingModal, setShowFloatingModal] = useState<boolean>(false);
  const [onboardFloatingTarget, setOnboardFloatingTarget] = useState<any | null>(null);
  const [onboardHallId, setOnboardHallId] = useState<string>("");
  const [onboardSeatNumber, setOnboardSeatNumber] = useState<string>("");
  const [onboardSubType, setOnboardSubType] = useState<"full_day" | "half_day">("full_day");
  const [onboardShiftId, setOnboardShiftId] = useState<string>("shift_1");
  const [onboardAmount, setOnboardAmount] = useState<string>("0");
  const [onboardPaymentMode, setOnboardPaymentMode] = useState<"cash" | "online">("cash");
  const [onboardingFloating, setOnboardingFloating] = useState<boolean>(false);
  const [onboardError, setOnboardError] = useState<string | null>(null);
  const [showFeeAnalyticsModal, setShowFeeAnalyticsModal] = useState<boolean>(false);
  const [feeAnalyticsTab, setFeeAnalyticsTab] = useState<"all" | "pending" | "advance" | "overdue">("all");
  const [editingSeatPremium, setEditingSeatPremium] = useState<boolean>(false);
  const [seatPremiumName, setSeatPremiumName] = useState<string>("Premium Seat");
  const [seatPremiumPrice, setSeatPremiumPrice] = useState<number>(1500);
  const [savingSeatPremium, setSavingSeatPremium] = useState<boolean>(false);

  // User Authentication & Role Detection
  const [isOwner, setIsOwner] = useState<boolean>(false);
  const [showPayEarlyModal, setShowPayEarlyModal] = useState<boolean>(false);

  useEffect(() => {
    const session = getStoredSession();
    if (session?.role === "staff" && !session?.isMaster) {
      setIsOwner(false);
      return;
    }
    const isSuper = isSuperAdminAuthenticated();
    const isOwnerAuth = isOwnerAuthorizedForSlug(slug);
    const ownerAuth =
      typeof window !== "undefined" &&
      (sessionStorage.getItem("target_lib_owner_auth") === "true" ||
        localStorage.getItem("target_lib_owner_auth") === "true");
    const isDemo = isDemoSlug(slug);
    const hasOwner =
      isSuper ||
      session?.isMaster ||
      isOwnerAuth ||
      ownerAuth ||
      isDemo ||
      session?.role === "owner" ||
      session?.role === "superadmin";

    setIsOwner(Boolean(hasOwner));
  }, [slug]);

  // Load Library & Settings with Offline Resilience & Request Deduplication
  const loadInfo = useCallback(async (force = false) => {
    try {
      const data = await fetchLibrarySettingsCached(slug, force);
      if (data) {
        if (data.library) setLibrary(data.library);
        if (data.settings) setSettings(data.settings);
        if (typeof window !== "undefined") {
          try {
            localStorage.setItem(
              `libraryos_cached_info_${slug}`,
              JSON.stringify({
                timestamp: Date.now(),
                library: data.library,
                settings: data.settings,
              })
            );
          } catch {}
        }
      }
    } catch (e) {
      console.warn("Error loading tenant info (using offline fallback if present):", e);
      if (typeof window !== "undefined") {
        try {
          const cached = localStorage.getItem(`libraryos_cached_info_${slug}`);
          if (cached) {
            const parsed = JSON.parse(cached);
            if (parsed?.library) setLibrary(parsed.library);
            if (parsed?.settings) setSettings(parsed.settings);
          }
        } catch {}
      }
    }
  }, [slug]);

  useEffect(() => {
    loadInfo();
  }, [loadInfo]);

  // Master override for testing/troubleshooting and superadmin
  const [hasAdminOverride, setHasAdminOverride] = useState(false);
  useEffect(() => {
    if (typeof window !== "undefined") {
      setHasAdminOverride(
        isSuperAdminAuthenticated() ||
        sessionStorage.getItem("target_lib_admin_override") === "true" ||
        localStorage.getItem("target_lib_admin_override") === "true"
      );
    }
  }, []);

  const totalSeatsRef = useRef(settings.total_seats);
  useEffect(() => {
    totalSeatsRef.current = settings.total_seats;
  }, [settings.total_seats]);

  // Load Seats with Snapshot Caching
  const fetchSeats = useCallback(() => {
    fetch(`/api/seats?slug=${encodeURIComponent(slug)}`, {
      cache: "no-store",
    })
      .then((r) => r.json())
      .then((data) => {
        let loadedSeats: SeatData[] = Array.isArray(data) ? data : [];
        const targetTotalSeats = totalSeatsRef.current;
        if (targetTotalSeats) {
          if (loadedSeats.length > targetTotalSeats) {
            loadedSeats = loadedSeats.slice(0, targetTotalSeats);
          } else if (loadedSeats.length < targetTotalSeats) {
            const existingNums = new Set(loadedSeats.map((s) => s.seat_number));
            for (let num = 1; num <= targetTotalSeats; num++) {
              if (!existingNums.has(num)) {
                loadedSeats.push({
                  seat_id: num,
                  seat_number: num,
                  occupied: false,
                  receipts: [],
                });
              }
            }
            loadedSeats.sort((a, b) => a.seat_number - b.seat_number);
          }
        }
        setSeats(loadedSeats);
        setLoading(false);
        if (typeof window !== "undefined" && loadedSeats.length > 0) {
          try {
            localStorage.setItem(
              `libraryos_cached_seats_${slug}`,
              JSON.stringify({
                timestamp: Date.now(),
                seats: loadedSeats,
              })
            );
          } catch (e) {
            console.warn("Could not save seats snapshot cache:", e);
          }
        }
      })
      .catch((err) => {
        console.warn("Network fetch failed for seats, checking local cache:", err);
        if (typeof window !== "undefined") {
          try {
            const cached = localStorage.getItem(`libraryos_cached_seats_${slug}`);
            if (cached) {
              const parsed = JSON.parse(cached);
              if (Array.isArray(parsed?.seats) && parsed.seats.length > 0) {
                setSeats(parsed.seats);
              }
            }
          } catch {}
        }
        setLoading(false);
      });
  }, [slug]);

  const fetchFloatingStudents = useCallback(async () => {
    try {
      const res = await fetch(`/api/receipts?slug=${encodeURIComponent(slug)}&shift_type=floating&active_only=true`);
      if (res.ok) {
        const data = await res.json();
        const loaded = Array.isArray(data) ? data : [];
        setFloatingStudents(loaded);
        if (typeof window !== "undefined") {
          try {
            localStorage.setItem(`libraryos_cached_floating_${slug}`, JSON.stringify(loaded));
          } catch {}
        }
      }
    } catch {
      if (typeof window !== "undefined") {
        try {
          const cached = localStorage.getItem(`libraryos_cached_floating_${slug}`);
          if (cached) {
            const parsed = JSON.parse(cached);
            if (Array.isArray(parsed)) setFloatingStudents(parsed);
          }
        } catch {}
      }
    }
  }, [slug]);

  useEffect(() => {
    fetchSeats();
    fetchFloatingStudents();
  }, [fetchSeats, fetchFloatingStudents]);

  // Online / Offline Network Listeners & Auto-Sync
  useEffect(() => {
    if (typeof window === "undefined") return;

    setIsOnline(navigator.onLine);

    const handleOnline = () => {
      setIsOnline(true);
      setJustReconnected(true);
      fetchSeats();
      fetchFloatingStudents();
      loadInfo();
      setTimeout(() => setJustReconnected(false), 4000);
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
  }, [fetchSeats, fetchFloatingStudents, loadInfo]);

  // Sound Notification Chime for Incoming Entrance QR Admissions
  const playAdmissionChime = () => {
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = "sine";
      osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
      osc.frequency.setValueAtTime(880, ctx.currentTime + 0.12); // A5
      gain.gain.setValueAtTime(0.25, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.38);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.38);
    } catch {
      // Audio autoplay policy fallback
    }
  };

  // Poll for Incoming Admission Requests
  const lastAdmissionFetchRef = useRef<number>(0);
  const fetchAdmissionRequests = useCallback(async (force = false) => {
    if (typeof navigator !== "undefined" && !navigator.onLine) return;
    if (typeof document !== "undefined" && document.hidden) return;
    const now = Date.now();
    if (!force && now - lastAdmissionFetchRef.current < 20000) return;
    lastAdmissionFetchRef.current = now;
    try {
      const res = await fetch(`/api/admission-requests?slug=${encodeURIComponent(slug)}&status=pending`);
      if (res.ok) {
        const data = await res.json();
        const incoming: AdmissionRequest[] = data.requests || [];
        setSelectedSeatForApproval((prev) => {
          const next = { ...prev };
          for (const item of incoming) {
            if (item.assigned_seat_id && !next[item.id]) {
              next[item.id] = item.assigned_seat_id;
            }
          }
          return next;
        });
        setAdmissionRequests((prev) => {
          if (incoming.length > prev.length && prev.length > 0) {
            playAdmissionChime();
          }
          return incoming;
        });
      }
    } catch {
      // Table may not exist yet or offline
    }
  }, [slug]);

  useEffect(() => {
    fetchAdmissionRequests(true);
    const interval = setInterval(() => fetchAdmissionRequests(false), 60000); // Check every 60 seconds when tab is visible
    const handleVisibility = () => {
      if (!document.hidden) fetchAdmissionRequests(false);
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [fetchAdmissionRequests]);

  // Close Seat Details modal on Escape key & sync premium editor state
  useEffect(() => {
    setEditingSeatPremium(false);
    if (selected) {
      const matched = resolvePremiumSeatForNumber(
        selected.seat_number,
        settings?.website_config,
        settings?.sections_config
      );
      setSeatPremiumName(matched?.name || "Premium Seat");
      setSeatPremiumPrice(matched?.price || 1500);
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (selected) setSelected(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selected, settings?.website_config, settings?.sections_config]);

  const handleSaveSeatPremium = async (makePremium: boolean) => {
    if (!selected || savingSeatPremium) return;
    setSavingSeatPremium(true);
    try {
      const hall = sections.find(
        (sec) => selected.seat_number >= sec.from_seat && selected.seat_number <= sec.to_seat
      );
      const dispNum = hall?.restart_numbering
        ? selected.seat_number - hall.from_seat + 1
        : selected.seat_number;
      const seatSpec = hall
        ? `${hall.name.trim()} (${dispNum})`
        : `Seat ${selected.seat_number}`;

      const prevWebsite = settings?.website_config || {};
      const prevTiers = Array.isArray(prevWebsite.premium_seats) ? prevWebsite.premium_seats : [];
      const existingMatch = resolvePremiumSeatForNumber(
        selected.seat_number,
        prevWebsite,
        sections
      );

      let nextTiers = prevTiers.filter((t) => t.id !== existingMatch?.id);
      if (makePremium) {
        const targetPrice = Math.max(1, Number(seatPremiumPrice) || 1500);
        nextTiers = [
          ...nextTiers,
          {
            id: existingMatch?.id || `prem-${selected.seat_number}-${Date.now()}`,
            name: seatPremiumName.trim() || "Premium Seat",
            seat_range: seatSpec,
            price: targetPrice,
            badge: "Premium Seat",
          },
        ];
      }

      const nextWebsiteConfig = {
        ...prevWebsite,
        show_premium_seats: nextTiers.length > 0,
        premium_seats: nextTiers,
      };

      const session = getStoredSession();
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (session?.token) headers.Authorization = `Bearer ${session.token}`;

      const res = await fetch(`/api/libraries/${encodeURIComponent(slug)}/settings`, {
        method: "PUT",
        credentials: "same-origin",
        headers,
        body: JSON.stringify({ website_config: nextWebsiteConfig }),
      });

      if (res.ok) {
        setSettings((prev) => ({ ...prev, website_config: nextWebsiteConfig }));
        setEditingSeatPremium(false);
        try {
          localStorage.setItem(`libraryos_settings_updated_at_${slug}`, String(Date.now()));
          window.dispatchEvent(new Event("library-settings-updated"));
        } catch {}
      }
    } finally {
      setSavingSeatPremium(false);
    }
  };

  // Handle Approve Admission Request
  const handleApproveRequest = async (req: AdmissionRequest) => {
    const seatId = selectedSeatForApproval[req.id];
    if (!seatId) {
      alert("Please select an available seat number for this student.");
      return;
    }

    setApprovingRequestId(req.id);
    try {
      const res = await fetch("/api/admission-requests", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: req.id,
          status: "approved",
          seat_id: seatId,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Approval failed");

      setApprovalFeedback({
        id: req.id,
        message: `Approved! Seat #${seatId} assigned to ${req.student_name}.`,
        receiptNo: data.receipt_no,
      });

      // Refresh seats and admission queue
      fetchSeats();
      fetchAdmissionRequests();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to approve");
    } finally {
      setApprovingRequestId(null);
    }
  };

  // Handle Reject Admission Request
  const handleRejectRequest = async (id: string) => {
    if (!confirm("Are you sure you want to reject this admission request?")) return;
    try {
      const res = await fetch("/api/admission-requests", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status: "rejected" }),
      });
      if (res.ok) {
        fetchAdmissionRequests();
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Seat classification helpers
  const isSeatFullDay = (s: SeatData) =>
    s.occupied &&
    !s.is_overdue &&
    s.status !== "due" &&
    s.status !== "partial_due" &&
    (s.status === "full_day" || s.receipts?.some((r) => r.subscription_type === "full_day"));

  const isSeatDoubleShift = (s: SeatData) =>
    s.occupied &&
    !s.is_overdue &&
    s.status !== "due" &&
    s.status !== "partial_due" &&
    !isSeatFullDay(s) &&
    (s.status === "double_shift" || s.can_accommodate_another === false || s.is_double_shift === true);

  const isSeatHalfDay = (s: SeatData) =>
    s.occupied &&
    !s.is_overdue &&
    s.status !== "due" &&
    s.status !== "partial_due" &&
    !isSeatFullDay(s) &&
    !isSeatDoubleShift(s);

  const isSeatDue = (s: SeatData) =>
    s.is_overdue || s.status === "due" || s.status === "partial_due";

  const freeCount = seats.filter((s) => !s.occupied).length;
  const dueCount = seats.filter(isSeatDue).length;
  const partialCount = seats.filter(isSeatHalfDay).length;
  const fullDayCount = seats.filter(isSeatFullDay).length;
  const doubleShiftCount = seats.filter(isSeatDoubleShift).length;

  // Active Floor & Hall Zones (configured in Settings with local-sync resilience)
  const sections: SectionConfig[] =
    settings.sections_config && settings.sections_config.length > 0
      ? settings.sections_config
      : (typeof window !== "undefined" && localStorage.getItem(`libraryos_sections_config_${slug}`))
      ? (() => {
          try {
            const parsed = JSON.parse(localStorage.getItem(`libraryos_sections_config_${slug}`) || "[]");
            return Array.isArray(parsed) && parsed.length > 0 ? parsed : getDefaultSections(settings.total_seats || 297);
          } catch {
            return getDefaultSections(settings.total_seats || 297);
          }
        })()
      : getDefaultSections(settings.total_seats || 297);

  const matchesFilter = (s: SeatData) => {
    // Status filtering
    if (filterStatus === "all") return true;
    if (filterStatus === "double_shift") return isSeatDoubleShift(s);
    if (filterStatus === "full_day") return isSeatFullDay(s);
    if (filterStatus === "half_day") return isSeatHalfDay(s);
    if (filterStatus === "free") return !s.occupied;
    if (filterStatus === "due") return isSeatDue(s);
    return true;
  };

  const seatColor = (s: SeatData) => {
    if (!s.occupied) {
      // GREEN: Free seat (0 occupants)
      return "bg-emerald-100 text-emerald-950 border-2 border-emerald-400 hover:bg-emerald-200 hover:border-emerald-500 hover:-translate-y-0.5 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border dark:border-emerald-500/20 dark:hover:bg-emerald-500/20 dark:hover:border-emerald-500/40 dark:hover:shadow-[0_0_10px_rgba(16,185,129,0.15)]";
    }
    if (s.is_overdue || s.status === "due") {
      // BLUE: Overdue fees
      return "bg-blue-100 text-blue-950 border-2 border-blue-400 hover:bg-blue-200 hover:border-blue-500 hover:-translate-y-0.5 dark:bg-blue-500/15 dark:text-blue-400 dark:border dark:border-blue-500/40 dark:hover:bg-blue-500/25 dark:hover:border-blue-500/60 dark:hover:shadow-[0_0_12px_rgba(59,130,246,0.3)]";
    }
    if (s.status === "partial_due") {
      // Gradient BLUE to ORANGE: 1 active shift + 1 overdue shift
      return "bg-gradient-to-br from-blue-100 to-orange-100 text-blue-950 border-2 border-blue-400 hover:border-blue-500 hover:-translate-y-0.5 dark:from-blue-500/20 dark:to-orange-500/20 dark:text-blue-300 dark:border dark:border-blue-400/50 dark:hover:border-blue-500/70 dark:hover:shadow-[0_0_12px_rgba(59,130,246,0.25)]";
    }
    if (isSeatFullDay(s)) {
      // RED: Full Day (1 person allocating the shift for all day for a fixed duration)
      return "bg-rose-100 text-rose-950 border-2 border-rose-400 hover:bg-rose-200 hover:border-rose-500 hover:-translate-y-0.5 dark:bg-rose-500/15 dark:text-rose-400 dark:border dark:border-rose-500/30 dark:hover:bg-rose-500/25 dark:hover:border-rose-500/50 dark:hover:shadow-[0_0_10px_rgba(244,63,94,0.2)]";
    }
    if (isSeatDoubleShift(s)) {
      // PURPLE: Completely occupied by multiple shifts and more shifts cannot be added
      return "bg-purple-100 text-purple-950 border-2 border-purple-400 hover:bg-purple-200 hover:border-purple-500 hover:-translate-y-0.5 dark:bg-purple-500/15 dark:text-purple-300 dark:border dark:border-purple-500/40 dark:hover:bg-purple-500/25 dark:hover:border-purple-500/60 dark:hover:shadow-[0_0_12px_rgba(168,85,247,0.3)]";
    }
    // ORANGE: Partially filled seat (1+ shifts occupied, yet another shift can still be filled)
    return "bg-orange-100 text-orange-950 border-2 border-orange-400 hover:bg-orange-200 hover:border-orange-500 hover:-translate-y-0.5 dark:bg-orange-500/15 dark:text-orange-400 dark:border dark:border-orange-500/30 dark:hover:bg-orange-500/25 dark:hover:border-orange-500/50 dark:hover:shadow-[0_0_10px_rgba(249,115,22,0.2)]";
  };

  const lastResizeWidthRef = useRef<number>(0);

  // Auto-fit calculation to scale seats steadily without scroll-induced jitter
  const calculateFit = useCallback(() => {
    if (!matrixContainerRef.current) return;
    const container = matrixContainerRef.current;
    const rect = container.getBoundingClientRect();
    const windowHeight = window.innerHeight;
    const windowWidth = window.innerWidth;

    // Mobile / small tablet fallback
    if (windowWidth < 640) {
      setComputedCols((prev) => (prev === 6 ? prev : 6));
      setTileSize((prev) => (prev === 44 ? prev : 44));
      return;
    }

    const availableWidth = rect.width > 0 ? rect.width : (windowWidth > 1280 ? 1200 : windowWidth - 48);
    // Use a scroll-independent height estimate so scrolling never resizes the seat grid
    const availableHeight = isFullscreen
      ? windowHeight - 120
      : Math.max(420, windowHeight - 240);

    const visibleCount = Math.max(
      1,
      seats.filter((s) => {
        if (filterStatus === "all") return true;
        if (filterStatus === "double_shift") return isSeatDoubleShift(s);
        if (filterStatus === "full_day") return isSeatFullDay(s);
        if (filterStatus === "half_day") return isSeatHalfDay(s);
        if (filterStatus === "free") return !s.occupied;
        if (filterStatus === "due") return isSeatDue(s);
        return true;
      }).length
    );
    const gap = 5;

    let bestCols = 16;
    let bestSize = 42;
    let maxFoundSize = 0;

    // Find the column count (from 10 to 32) that gives the largest legible tile size fitting within availableHeight
    for (let c = 10; c <= 32; c++) {
      const rows = Math.ceil(visibleCount / c);
      const widthPerCol = (availableWidth - (c - 1) * gap) / c;
      const heightPerRow = (availableHeight - (rows - 1) * gap) / rows;
      const s = Math.min(widthPerCol, heightPerRow);

      if (s > maxFoundSize && s >= 24) {
        maxFoundSize = s;
        bestCols = c;
        bestSize = Math.floor(s);
      }
    }

    const nextCols = maxFoundSize > 0 ? bestCols : visibleCount > 150 ? 22 : 14;
    const nextSize = maxFoundSize > 0 ? Math.min(bestSize, 68) : 38;
    setComputedCols((prev) => (prev === nextCols ? prev : nextCols));
    setTileSize((prev) => (prev === nextSize ? prev : nextSize));
  }, [seats, filterStatus, isFullscreen]);

  // Restore saved layout & size preferences from localStorage
  const syncMatrixPreferences = useCallback(() => {
    try {
      const savedPreset = localStorage.getItem("library_seat_matrix_preset") as SizePreset | null;
      const savedTileSize = localStorage.getItem("library_seat_matrix_tile_size");
      const savedWide = localStorage.getItem("library_seat_matrix_is_wide");

      if (savedPreset) setSizePreset(savedPreset);
      if (savedTileSize) setTileSize(Number(savedTileSize));
      if (savedWide !== null) setIsWideLayout(savedWide === "true");
      const savedUiStyle = (localStorage.getItem(`libraryos_seat_ui_style_${slug}`) || localStorage.getItem("libraryos_seat_ui_style")) as any;
      if (savedUiStyle && ["classic", "cubicles", "minimal", "capsules"].includes(savedUiStyle)) {
        setSeatUiStyle(savedUiStyle);
      } else if (settings?.seat_ui_style) {
        setSeatUiStyle(settings.seat_ui_style as any);
      }
    } catch {
      // ignore
    }
  }, [slug, settings]);

  useEffect(() => {
    syncMatrixPreferences();
  }, [syncMatrixPreferences]);

  // Live synchronizer: re-fetch settings, seats, and UI styles when settings are updated in another tab or dialog
  useEffect(() => {
    const handleSettingsUpdated = () => {
      loadInfo(true);
      fetchSeats();
      syncMatrixPreferences();
    };

    const matrixPrefKeys = new Set([
      "library_seat_matrix_preset",
      "library_seat_matrix_tile_size",
      "library_seat_matrix_is_wide",
      "libraryos_seat_ui_style",
      `libraryos_seat_ui_style_${slug}`,
    ]);

    const handleStorageChange = (e: StorageEvent) => {
      if (!e.key) return;
      // Ignore cache writes (libraryos_cached_seats_*, libraryos_cached_info_*, etc.) to prevent cross-tab infinite loops
      if (e.key === `libraryos_settings_updated_at_${slug}` || e.key === "libraryos_settings_updated_at") {
        loadInfo(true);
        fetchSeats();
        syncMatrixPreferences();
      } else if (matrixPrefKeys.has(e.key)) {
        syncMatrixPreferences();
      }
    };

    window.addEventListener("library-settings-updated", handleSettingsUpdated);
    window.addEventListener("storage", handleStorageChange);
    return () => {
      window.removeEventListener("library-settings-updated", handleSettingsUpdated);
      window.removeEventListener("storage", handleStorageChange);
    };
  }, [slug, loadInfo, fetchSeats, syncMatrixPreferences]);

  // Save layout & size preferences
  useEffect(() => {
    try {
      localStorage.setItem("library_seat_matrix_preset", sizePreset);
      localStorage.setItem("library_seat_matrix_tile_size", tileSize.toString());
      localStorage.setItem("library_seat_matrix_is_wide", isWideLayout.toString());
    } catch {
      // ignore
    }
  }, [sizePreset, tileSize, isWideLayout]);

  // Listen for native Fullscreen events (Esc key or browser exit)
  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener("fullscreenchange", handleFsChange);
    return () => document.removeEventListener("fullscreenchange", handleFsChange);
  }, []);

  // Trigger calculateFit whenever seats or filters update in "fit" mode
  useEffect(() => {
    if (sizePreset === "fit" && seats.length > 0) {
      const t = setTimeout(calculateFit, 60);
      return () => clearTimeout(t);
    }
  }, [seats.length, filterStatus, sizePreset, isWideLayout, isFullscreen, calculateFit]);

  // Recalculate only on horizontal window resize (ignore vertical scroll bar / address bar shifts)
  useEffect(() => {
    if (sizePreset !== "fit") return;
    lastResizeWidthRef.current = window.innerWidth;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const handleResize = () => {
      if (window.innerWidth === lastResizeWidthRef.current) return;
      lastResizeWidthRef.current = window.innerWidth;
      if (timer) clearTimeout(timer);
      timer = setTimeout(calculateFit, 120);
    };
    window.addEventListener("resize", handleResize);
    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener("resize", handleResize);
    };
  }, [sizePreset, calculateFit]);

  // Fullscreen monitor mode toggle
  const toggleFullscreen = () => {
    if (!matrixContainerRef.current) return;
    if (!document.fullscreenElement) {
      matrixContainerRef.current.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
    }
  };

  const shiftLabel = (shift: string | null, subType?: string) => {
    return getShiftDisplayLabel(shift, subType, settings.shifts_config || DEFAULT_SHIFTS);
  };

  const getRenewUrl = (r: ReceiptData) => {
    const today = getTodayIST();
    const nextStart =
      r.end_date && r.end_date >= today ? computeEndDate(r.end_date, 1) : today;
    const params = new URLSearchParams({
      student_id: r.student_id.toString(),
      seat_number: selected?.seat_number.toString() || "",
      subscription_type: r.subscription_type,
      shift_type: r.shift_type || "",
      has_sheet: r.has_sheet ? "true" : "false",
      amount: r.amount_paid.toString(),
      start_date: nextStart,
      slug: slug,
    });
    return `/l/${slug}/new-receipt?${params.toString()}`;
  };

  const handleVacateSeat = async (receiptNo: number, mode: "vacate" | "cancel" = "vacate") => {
    setVacating(receiptNo);
    const previousSeats = seats;

    // Optimistic UI update: instantly free the seat (< 5ms) so the UI responds without lag
    setSeats((prevSeats) =>
      prevSeats.map((seat) => {
        if (seat.receipts.some((r) => r.receipt_no === receiptNo)) {
          const remaining = seat.receipts.filter((r) => r.receipt_no !== receiptNo);
          return {
            ...seat,
            occupied: remaining.length > 0,
            is_overdue: false,
            has_due: false,
            status: remaining.length > 0 ? "occupied" : "free",
            receipts: remaining,
            receipt: remaining[0] || null,
            member: remaining[0]?.member || null,
          };
        }
        return seat;
      })
    );
    setSelected(null);
    setVacateModalTarget(null);

    try {
      const res =
        mode === "cancel"
          ? await fetch(`/api/receipts?receipt_no=${receiptNo}&slug=${encodeURIComponent(slug)}`, {
              method: "DELETE",
            })
          : await fetch("/api/receipts", {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ receipt_no: receiptNo }),
            });
      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        setSeats(previousSeats); // Rollback on error
        alert(`Error: ${errorData.error || "Failed to vacate seat"}`);
      } else {
        // Quiet background re-sync to ensure exact state with DB
        fetchSeats();
      }
    } catch (e: any) {
      console.error(e);
      setSeats(previousSeats); // Rollback on error
      alert(`Error: ${e.message || "Failed to vacate seat"}`);
    } finally {
      setVacating(null);
    }
  };

  // Free seats list for assigning
  const freeSeats = seats.filter((s) => !s.occupied);

  // Compute live subscription and trial access status
  const access = getLibraryAccessStatus(library);

  // If trial expired or past due, strictly lock UI behind paywall while preserving 100% of data (never block superadmin)
  if (access.isBlocked && !hasAdminOverride && !isSuperAdminAuthenticated()) {
    return (
      <div className="flex flex-col min-h-screen bg-background text-foreground pb-20">
        <TenantAccessBarrier
          library={library}
          access={access}
          onRefresh={loadInfo}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col min-h-screen bg-background text-foreground pb-20">
      <div className={`flex-1 w-full min-w-0 mx-auto px-2.5 sm:px-6 py-3 sm:py-4 space-y-4 transition-all duration-300 ${isWideLayout ? "sm:max-w-[98vw]" : "sm:max-w-[1680px]"}`}>
        {/* Interactive Demo Top Banner */}
        {isDemoSlug(slug) && (
          <div className="bg-gradient-to-r from-amber-500/10 via-rose-500/10 to-amber-500/10 border border-amber-500/25 rounded-3xl p-4 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-3 text-xs animate-in fade-in">
            <div className="flex items-center gap-3">
              <span className="text-2xl p-2 rounded-2xl bg-amber-500/15 border border-amber-500/25 shrink-0">
                🧪
              </span>
              <div>
                <div className="font-extrabold text-sm text-text-main flex items-center gap-2">
                  <span>Interactive Demo Desk</span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-700 dark:text-amber-300">
                    Synthetic Sample Records
                  </span>
                </div>
                <p className="text-text-muted mt-0.5 leading-relaxed">
                  All 200 seats, double-shifts, daily collections, and student profiles are simulated sample records. Click any seat to test inspections, view shifts, and test approval chimes!
                </p>
              </div>
            </div>
            <Link
              href="/signup"
              className="w-full sm:w-auto px-4 py-2.5 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white font-extrabold text-xs shadow-md shadow-rose-600/20 transition active:scale-95 text-center shrink-0"
            >
              Launch Your Own Library (21-Day Trial) 🚀
            </Link>
          </div>
        )}

        {/* Testing Phase: 21-Day Free Trial Notice Banner */}
        {access.isTrial && !access.isBlocked && !isDemoSlug(slug) && (
          <div className="bg-gradient-to-r from-amber-500/10 via-amber-500/15 to-amber-500/10 border border-amber-500/30 rounded-3xl p-4 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-3 text-xs animate-in fade-in">
            <div className="flex items-center gap-3">
              <span className="text-2xl p-2 rounded-2xl bg-amber-500/15 border border-amber-500/25 shrink-0">
                ⏳
              </span>
              <div>
                <div className="font-extrabold text-sm text-text-main flex items-center gap-2">
                  <span>Testing Phase: 21-Day Free Trial</span>
                  <span className="text-[10px] font-black px-2.5 py-0.5 rounded-full bg-amber-500/25 text-amber-700 dark:text-amber-300">
                    {access.trialDaysRemaining} Day{access.trialDaysRemaining === 1 ? "" : "s"} Remaining
                  </span>
                </div>
                <p className="text-text-muted mt-0.5 leading-relaxed">
                  You are evaluating KaroPadhai. All your seats, shifts, student admissions, and fee receipts are safely preserved in the cloud database.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => setShowPayEarlyModal(true)}
                className="w-full sm:w-auto px-4 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs shadow-md shadow-emerald-600/20 transition active:scale-95 text-center cursor-pointer flex items-center justify-center gap-1.5"
              >
                <span>⚡</span> Pay &amp; Activate Plan Early 🚀
              </button>
            </div>
          </div>
        )}

        {/* PWA Offline Mode Notice */}
        {!isOnline && (
          <div className="bg-amber-500/15 border-2 border-amber-500/40 rounded-3xl p-4 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-3 text-xs animate-in fade-in">
            <div className="flex items-center gap-3">
              <span className="text-2xl p-2 rounded-2xl bg-amber-500/20 border border-amber-500/30 shrink-0">
                📡
              </span>
              <div>
                <div className="font-extrabold text-sm text-amber-950 dark:text-amber-300 flex items-center gap-2">
                  <span>Offline Resilience Mode Active</span>
                  <span className="text-[10px] font-black px-2.5 py-0.5 rounded-full bg-amber-500/30 text-amber-900 dark:text-amber-200">
                    Local Device Cache
                  </span>
                </div>
                <p className="text-amber-900/80 dark:text-amber-300/80 mt-0.5 leading-relaxed">
                  Basement/network disconnect detected. The seat matrix and cached records are operating seamlessly from your device&apos;s high-speed local cache. Updates will auto-sync the moment connectivity is restored.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                fetchSeats();
                fetchFloatingStudents();
                loadInfo();
              }}
              className="w-full sm:w-auto px-4 py-2 rounded-2xl bg-amber-600 hover:bg-amber-500 text-white font-extrabold text-xs shadow transition active:scale-95 text-center shrink-0 cursor-pointer flex items-center justify-center gap-1.5"
            >
              <span>🔄</span> Re-check Connection
            </button>
          </div>
        )}

        {/* Reconnected Banner */}
        {justReconnected && isOnline && (
          <div className="bg-emerald-500/15 border-2 border-emerald-500/40 rounded-3xl p-3.5 shadow-sm flex items-center justify-between gap-3 text-xs animate-in fade-in slide-in-from-top-2 text-emerald-950 dark:text-emerald-300">
            <div className="flex items-center gap-2.5">
              <span className="text-xl">✅</span>
              <div>
                <div className="font-extrabold text-sm">Connection Restored!</div>
                <div className="text-[11px] text-emerald-900/80 dark:text-emerald-300/80">Live cloud sync complete. Desk seat matrix is synchronized with the server.</div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setJustReconnected(false)}
              className="text-xs font-bold px-3 py-1.5 rounded-xl hover:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 transition cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Section: Real-Time Incoming Admission Requests Drawer */}
        {admissionRequests.length > 0 && (
          <div className="bg-card-bg border-2 border-emerald-500/40 rounded-3xl p-5 shadow-lg space-y-4 animate-in fade-in slide-in-from-top-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="flex h-3 w-3 relative">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500"></span>
                </span>
                <h2 className="font-black text-sm text-text-main flex items-center gap-2">
                  <span>🔔</span> Incoming Door Admissions Waiting for Soundbox Verification
                </h2>
                <span className="text-xs font-black px-2 py-0.5 rounded-full bg-emerald-500 text-white">
                  {admissionRequests.length}
                </span>
              </div>
              <button
                onClick={() => fetchAdmissionRequests(true)}
                className="text-xs text-text-muted hover:text-text-main underline cursor-pointer"
              >
                Refresh Queue
              </button>
            </div>

            {/* Request Cards Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {admissionRequests.map((req) => (
                <div
                  key={req.id}
                  className="p-4 rounded-2xl bg-background border border-panel-border shadow-sm space-y-3"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="font-black text-sm text-text-main">{req.student_name}</div>
                      <div className="text-xs font-mono text-text-muted">{req.student_phone}</div>
                    </div>
                    <div className="text-right">
                      <div className="text-base font-black text-emerald-600 dark:text-emerald-400">
                        ₹{req.amount_paid}
                      </div>
                      <div className="text-[10px] font-bold text-text-muted uppercase">
                        {req.subscription_type === "full_day" ? "Full Day" : "Half Day"} {req.has_sheet ? "(+Sheet)" : ""}
                      </div>
                    </div>
                  </div>

                  {/* UTR Soundbox Verification Badge */}
                  <div className="p-2.5 rounded-xl bg-neutral-500/5 border border-dashed border-panel-border flex items-center justify-between text-xs">
                    <div>
                      <span className="text-[10px] font-bold text-text-muted uppercase block">
                        Soundbox UTR Number
                      </span>
                      <span className="font-mono font-black text-rose-600 dark:text-rose-400 tracking-wider text-sm">
                        {req.utr_number || "No UTR Entered"}
                      </span>
                    </div>
                    <span className="text-[10px] font-bold px-2 py-1 rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-300">
                      Verify on Soundbox
                    </span>
                  </div>

                  {/* Seat Allocation & Action Buttons */}
                  <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 pt-1">
                    <select
                      value={selectedSeatForApproval[req.id] || ""}
                      onChange={(e) =>
                        setSelectedSeatForApproval({
                          ...selectedSeatForApproval,
                          [req.id]: Number(e.target.value),
                        })
                      }
                      className="min-w-0 flex-1 bg-card-bg border border-panel-border text-xs rounded-xl px-2.5 py-2 font-semibold text-text-main focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
                    >
                      <option value="">-- Assign Free Seat --</option>
                      {freeSeats.map((fs) => {
                        const hall = sections.find(
                          (sec) => fs.seat_number >= sec.from_seat && fs.seat_number <= sec.to_seat
                        );
                        const dispNum = hall?.restart_numbering
                          ? fs.seat_number - hall.from_seat + 1
                          : fs.seat_number;
                        return (
                          <option key={fs.seat_id} value={fs.seat_number}>
                            {hall ? `${hall.name} • Seat #${dispNum}` : `Seat #${dispNum}`} (Free)
                          </option>
                        );
                      })}
                    </select>

                    <button
                      onClick={() => handleApproveRequest(req)}
                      disabled={approvingRequestId === req.id}
                      className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold shadow-sm transition active:scale-95 disabled:opacity-50 cursor-pointer"
                    >
                      {approvingRequestId === req.id ? "Assigning..." : "✓ Approve"}
                    </button>

                    <button
                      onClick={() => handleRejectRequest(req.id)}
                      className="px-2.5 py-2 rounded-xl border border-panel-border hover:bg-rose-500/10 hover:text-rose-600 text-xs font-semibold text-text-muted transition cursor-pointer"
                      title="Reject Request"
                    >
                      ✕
                    </button>
                  </div>

                  {approvalFeedback?.id === req.id && (
                    <div className="text-xs text-emerald-600 dark:text-emerald-400 font-bold flex items-center justify-between">
                      <span>{approvalFeedback.message}</span>
                      {approvalFeedback.receiptNo && (
                        <Link
                          href={`/receipts/${approvalFeedback.receiptNo}`}
                          target="_blank"
                          className="underline"
                        >
                          View Pass →
                        </Link>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Stats Metrics Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5 sm:gap-3">
          <button
            onClick={() => setFilterStatus("all")}
            className={`p-3 rounded-2xl border text-left transition cursor-pointer ${
              filterStatus === "all"
                ? "bg-slate-100 dark:bg-neutral-800 border-2 dark:border border-slate-900 dark:border-neutral-500 shadow-sm"
                : "bg-card-bg border-panel-border hover:border-slate-300 dark:hover:border-neutral-700 shadow-2xs"
            }`}
          >
            <div className="text-[10px] uppercase font-bold text-slate-600 dark:text-text-muted tracking-wider">Total Seats</div>
            <div className="text-xl font-black font-mono mt-0.5 text-foreground">{seats.length}</div>
          </button>

          <button
            onClick={() => setFilterStatus("free")}
            className={`p-3 rounded-2xl border text-left transition cursor-pointer ${
              filterStatus === "free"
                ? "bg-emerald-100 dark:bg-emerald-500/15 border-2 dark:border border-emerald-600 dark:border-emerald-500 shadow-sm"
                : "bg-emerald-50/70 dark:bg-card-bg border-emerald-200 dark:border-panel-border hover:border-emerald-400 dark:hover:border-neutral-700 shadow-2xs"
            }`}
          >
            <div className="text-[10px] uppercase font-bold text-emerald-800 dark:text-emerald-400 tracking-wider">🟢 Free Seats</div>
            <div className="text-xl font-black font-mono text-emerald-950 dark:text-emerald-400 mt-0.5">{freeCount}</div>
          </button>

          <button
            onClick={() => setFilterStatus("full_day")}
            className={`p-3 rounded-2xl border text-left transition cursor-pointer ${
              filterStatus === "full_day"
                ? "bg-rose-100 dark:bg-rose-500/15 border-2 dark:border border-rose-600 dark:border-rose-500 shadow-sm"
                : "bg-rose-50/70 dark:bg-card-bg border-rose-200 dark:border-panel-border hover:border-rose-400 dark:hover:border-neutral-700 shadow-2xs"
            }`}
          >
            <div className="text-[10px] uppercase font-bold text-rose-800 dark:text-rose-400 tracking-wider">🔴 Full Day</div>
            <div className="text-xl font-black font-mono text-rose-950 dark:text-rose-400 mt-0.5">{fullDayCount}</div>
          </button>

          <button
            onClick={() => setFilterStatus("half_day")}
            className={`p-3 rounded-2xl border text-left transition cursor-pointer ${
              filterStatus === "half_day"
                ? "bg-orange-100 dark:bg-orange-500/15 border-2 dark:border border-orange-600 dark:border-orange-500 shadow-sm"
                : "bg-orange-50/70 dark:bg-card-bg border-orange-200 dark:border-panel-border hover:border-orange-400 dark:hover:border-neutral-700 shadow-2xs"
            }`}
          >
            <div className="text-[10px] uppercase font-bold text-orange-800 dark:text-orange-400 tracking-wider">🟠 Partially Filled</div>
            <div className="text-xl font-black font-mono text-orange-950 dark:text-orange-400 mt-0.5">{partialCount}</div>
          </button>

          <button
            onClick={() => setFilterStatus("double_shift")}
            className={`p-3 rounded-2xl border text-left transition cursor-pointer ${
              filterStatus === "double_shift"
                ? "bg-purple-100 dark:bg-purple-500/15 border-2 dark:border border-purple-600 dark:border-purple-500 shadow-sm"
                : "bg-purple-50/70 dark:bg-card-bg border-purple-200 dark:border-panel-border hover:border-purple-400 dark:hover:border-neutral-700 shadow-2xs"
            }`}
          >
            <div className="text-[10px] uppercase font-bold text-purple-800 dark:text-purple-400 tracking-wider">🟣 Multiple Shifts (Full)</div>
            <div className="text-xl font-black font-mono text-purple-950 dark:text-purple-300 mt-0.5">{doubleShiftCount}</div>
          </button>

          <button
            onClick={() => setFilterStatus("due")}
            className={`p-3 rounded-2xl border text-left transition cursor-pointer ${
              filterStatus === "due"
                ? "bg-blue-100 dark:bg-blue-500/15 border-2 dark:border border-blue-600 dark:border-blue-500 shadow-sm"
                : "bg-blue-50/70 dark:bg-card-bg border-blue-200 dark:border-panel-border hover:border-blue-400 dark:hover:border-neutral-700 shadow-2xs"
            }`}
          >
            <div className="text-[10px] uppercase font-bold text-blue-800 dark:text-blue-400 tracking-wider">🔵 Overdue Fees</div>
            <div className="text-xl font-black font-mono text-blue-950 dark:text-blue-400 mt-0.5">{dueCount}</div>
          </button>

          <button
            onClick={() => setShowFloatingModal(true)}
            className="p-3 rounded-2xl border text-left transition cursor-pointer bg-indigo-50/70 dark:bg-card-bg border-indigo-200 dark:border-panel-border hover:border-indigo-400 dark:hover:border-neutral-700 shadow-2xs group"
          >
            <div className="text-[10px] uppercase font-bold text-indigo-800 dark:text-indigo-400 tracking-wider flex items-center justify-between">
              <span>🌐 Floating Pass</span>
              <span className="text-[9px] text-indigo-600 dark:text-indigo-400 font-extrabold opacity-75 group-hover:opacity-100 transition">View →</span>
            </div>
            <div className="text-xl font-black font-mono text-indigo-950 dark:text-indigo-300 mt-0.5">
              {floatingStudents.length}
            </div>
          </button>

          {(() => {
            const feeItemsCount = seats.reduce((acc, s) => {
              const recs = s.receipts || [];
              return acc + recs.filter((r) => {
                const v = computeFeeVariance(r.amount_paid, r.expected_amount);
                return v.type === "less" || v.type === "more";
              }).length;
            }, 0) + floatingStudents.filter((st: any) => {
              const v = computeFeeVariance(st.amount_paid, st.expected_amount);
              return v.type === "less" || v.type === "more";
            }).length;
            return (
              <button
                onClick={() => setShowFeeAnalyticsModal(true)}
                className="p-3 rounded-2xl border text-left transition cursor-pointer bg-amber-50/80 dark:bg-card-bg border-amber-200 dark:border-panel-border hover:border-amber-400 dark:hover:border-neutral-700 shadow-2xs group"
              >
                <div className="text-[10px] uppercase font-bold text-amber-800 dark:text-amber-400 tracking-wider flex items-center justify-between">
                  <span>🟡 Fee Status</span>
                  <span className="text-[9px] text-amber-700 dark:text-amber-400 font-extrabold opacity-75 group-hover:opacity-100 transition">Analytics →</span>
                </div>
                <div className="text-xl font-black font-mono text-amber-950 dark:text-amber-300 mt-0.5">
                  {feeItemsCount}
                </div>
              </button>
            );
          })()}
        </div>

        {/* Cinema Seats Matrix */}
        <div
          ref={matrixContainerRef}
          className={`bg-card-bg border border-panel-border rounded-3xl p-3 sm:p-5 shadow-sm space-y-4 transition-all ${
            isFullscreen ? "fixed inset-0 z-50 rounded-none overflow-y-auto p-6 bg-background" : ""
          }`}
        >
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-panel-border pb-3.5">
            <div className="flex items-center gap-3">
              <h2 className="font-black text-sm sm:text-base flex items-center gap-2">
                <span>🎬</span> Real-Time Seat Matrix Layout
              </h2>
              <span className="text-xs text-text-muted font-medium bg-neutral-500/10 px-2.5 py-0.5 rounded-full">
                Showing {seats.filter(matchesFilter).length} of {seats.length} seats
              </span>
            </div>

            {/* Quick Status Legend & Fullscreen Button */}
            <div className="flex items-center flex-wrap gap-1.5 sm:gap-2 text-[11px] font-bold">
              <span className="px-2 py-0.5 rounded-lg bg-emerald-100 text-emerald-950 border border-emerald-400 dark:bg-emerald-500/15 dark:text-emerald-400 dark:border-emerald-500/20">
                🟢 Free
              </span>
              <span className="px-2 py-0.5 rounded-lg bg-rose-100 text-rose-950 border border-rose-400 dark:bg-rose-500/15 dark:text-rose-400 dark:border-rose-500/20">
                🔴 Full Day
              </span>
              <span className="px-2 py-0.5 rounded-lg bg-orange-100 text-orange-950 border border-orange-400 dark:bg-orange-500/15 dark:text-orange-400 dark:border-orange-500/20">
                🟠 Partially Filled
              </span>
              <span className="px-2 py-0.5 rounded-lg bg-purple-100 text-purple-950 border border-purple-400 dark:bg-purple-500/15 dark:text-purple-300 dark:border-purple-500/20">
                🟣 Multiple Shifts (Full)
              </span>
              <span className="px-2 py-0.5 rounded-lg bg-blue-100 text-blue-950 border border-blue-400 dark:bg-blue-500/15 dark:text-blue-400 dark:border-blue-500/20">
                🔵 Overdue
              </span>

              <button
                onClick={toggleFullscreen}
                className="ml-auto px-2.5 py-1 rounded-lg border border-panel-border bg-background hover:bg-neutral-500/10 text-text-muted hover:text-text-main text-[11px] font-bold transition cursor-pointer flex items-center gap-1"
                title="Toggle Fullscreen"
              >
                {isFullscreen ? "✕ Exit Fullscreen" : "⛶ Fullscreen"}
              </button>
            </div>
          </div>

          {loading && seats.length === 0 ? (
            <div
              style={{
                display: "grid",
                gridTemplateColumns:
                  sizePreset === "fit"
                    ? `repeat(${computedCols}, minmax(0, 1fr))`
                    : sizePreset === "custom"
                    ? `repeat(auto-fill, minmax(${tileSize}px, 1fr))`
                    : sizePreset === "compact"
                    ? `repeat(auto-fill, minmax(36px, 1fr))`
                    : sizePreset === "standard"
                    ? `repeat(auto-fill, minmax(54px, 1fr))`
                    : `repeat(auto-fill, minmax(72px, 1fr))`,
                gap: tileSize < 36 ? "4px" : "6px",
              }}
              className="w-full"
            >
              {Array.from({ length: settings.total_seats || 60 }).map((_, i) => (
                <div
                  key={i}
                  style={{
                    height: sizePreset === "fit" ? `${Math.max(26, tileSize)}px` : undefined,
                    minHeight: sizePreset !== "fit" ? `${tileSize}px` : undefined,
                  }}
                  className="rounded-lg sm:rounded-xl border border-panel-border/30 bg-neutral-500/5 flex flex-col items-center justify-center p-0.5 text-text-muted/30 font-mono text-[10px]"
                >
                  #{i + 1}
                </div>
              ))}
            </div>
          ) : sections.length > 0 ? (
            /* Render with clean, slight split between sections in the single desk box */
            <div className="space-y-6 w-full">
              {sections.map((sec) => {
                const secSeats = seats
                  .filter((s) => s.seat_number >= sec.from_seat && s.seat_number <= sec.to_seat)
                  .filter(matchesFilter);
                if (secSeats.length === 0) return null;
                const occCount = secSeats.filter((s) => s.occupied).length;

                return (
                  <div key={sec.id} className="space-y-2.5">
                    {/* Subtle section label with seat range & occupancy */}
                    <div className="flex items-center gap-2 pt-1">
                      <span className="text-xs font-black uppercase tracking-wider text-text-muted flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-rose-500/80 inline-block" />
                        {sec.name}
                      </span>
                      <span className="text-[11px] font-mono text-text-muted/70">
                        {sec.restart_numbering
                          ? `(Seats 1–${sec.to_seat - sec.from_seat + 1})`
                          : `(Seats ${sec.from_seat}–${sec.to_seat})`}
                      </span>
                      <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-neutral-500/10 text-text-muted">
                        {occCount} of {secSeats.length} occupied
                      </span>
                      <div className="h-px bg-panel-border flex-1 ml-2" />
                    </div>

                    {/* Section Seats Grid */}
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns:
                          sizePreset === "fit"
                            ? `repeat(${computedCols}, minmax(0, 1fr))`
                            : sizePreset === "custom"
                            ? `repeat(auto-fill, minmax(${tileSize}px, 1fr))`
                            : sizePreset === "compact"
                            ? `repeat(auto-fill, minmax(36px, 1fr))`
                            : sizePreset === "standard"
                            ? `repeat(auto-fill, minmax(54px, 1fr))`
                            : `repeat(auto-fill, minmax(72px, 1fr))`,
                        gap: tileSize < 36 ? "4px" : "6px",
                      }}
                      className="w-full"
                    >
                      {secSeats.map((seat, idx) => {
                        const isTiny = tileSize < 34;
                        const isSmall = tileSize >= 34 && tileSize < 46;
                        const isMedium = tileSize >= 46 && tileSize < 62;
                        const animDelay = isAppStarting ? `${Math.min(180, idx * 3)}ms` : undefined;
                        const displayNumber = sec.restart_numbering
                          ? seat.seat_number - sec.from_seat + 1
                          : seat.seat_number;
                        const premiumTier = resolvePremiumSeatForNumber(
                          seat.seat_number,
                          settings?.website_config,
                          sections
                        );

                        return (
                          <button
                            key={seat.seat_id}
                            onClick={() => setSelected(seat)}
                            style={{
                              height: sizePreset === "fit" ? `${Math.max(26, tileSize)}px` : undefined,
                              minHeight: sizePreset !== "fit" ? `${tileSize}px` : undefined,
                              animationDelay: animDelay,
                            }}
                            title={`${sec.name} Seat #${displayNumber}${
                              sec.restart_numbering ? ` (Desk #${seat.seat_number})` : ""
                            }${premiumTier ? ` • ⭐ ${premiumTier.name} (₹${premiumTier.price}/mo)` : ""} • ${
                              !seat.occupied
                                ? "Free (Available)"
                                : seat.is_overdue
                                ? `Due • ${seat.receipts?.[0]?.member?.name || "Student"}`
                                : isSeatDoubleShift(seat)
                                ? `2x Shift • ${seat.receipts?.map((r) => r.member?.name).filter(Boolean).join(" & ") || "2 Students"}`
                                : `${seat.status?.replace("_", " ") || "Occupied"} • ${seat.receipts?.[0]?.member?.name || "Student"}`
                            }`}
                            className={`${isAppStarting ? "animate-seat-start" : ""} ${
                              seatUiStyle === "cubicles"
                                ? "rounded-t-xs rounded-b-xl border-t-[3.5px] border-t-current/60 shadow-xs"
                                : seatUiStyle === "minimal"
                                ? "rounded-sm border-[1.5px] shadow-none"
                                : seatUiStyle === "capsules"
                                ? "rounded-full shadow-inner ring-1 ring-white/10"
                                : "rounded-lg sm:rounded-xl shadow-xs"
                            } flex flex-col items-center justify-center p-0.5 font-bold cursor-pointer transition-colors transition-transform duration-150 relative group ${seatColor(
                              seat
                            )}`}
                          >
                            {seatUiStyle === "cubicles" && !isTiny && (
                              <span className="w-3.5 sm:w-5 h-0.5 rounded-full bg-current opacity-30 mt-0.5 mb-auto" />
                            )}
                            {premiumTier && (
                              <span
                                className="absolute top-0.5 right-0.5 text-[8px] sm:text-[9px] leading-none text-amber-500 drop-shadow-xs pointer-events-none"
                                title={`⭐ ${premiumTier.name} (₹${premiumTier.price}/mo)`}
                              >
                                ★
                              </span>
                            )}
                            {seatUiStyle === "minimal" && !isTiny && !premiumTier && (isSeatDoubleShift(seat) || seat.is_overdue) && (
                              <span className="absolute top-0.5 right-0.5 w-1.5 h-1.5 rounded-full bg-current opacity-90" />
                            )}
                            <span
                              className={`leading-none ${
                                seatUiStyle === "minimal" ? "font-sans font-black tracking-tight" : "font-mono font-black"
                              } ${
                                isTiny
                                  ? "text-[9px]"
                                  : isSmall
                                  ? "text-[11px]"
                                  : isMedium
                                  ? "text-xs"
                                  : "text-sm"
                              }`}
                            >
                              {displayNumber}
                            </span>
                            {!isTiny && isSeatDoubleShift(seat) && seatUiStyle !== "minimal" && (
                              <span
                                className={`font-black uppercase tracking-tighter leading-none mt-0.5 ${
                                  isSmall ? "text-[6px]" : "text-[8px]"
                                }`}
                              >
                                2x
                              </span>
                            )}
                            {!isTiny && seat.is_overdue && seatUiStyle !== "minimal" && (
                              <span
                                className={`font-black uppercase tracking-tighter leading-none mt-0.5 text-rose-600 dark:text-rose-400 ${
                                  isSmall ? "text-[6px]" : "text-[8px]"
                                }`}
                              >
                                Due
                              </span>
                            )}
                            {isTiny && (isSeatDoubleShift(seat) || seat.is_overdue) && (
                              <span className="w-1 h-1 rounded-full bg-current mt-0.5" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            /* Single unified grid when no sections are selected/configured */
            <div
              style={{
                display: "grid",
                gridTemplateColumns:
                  sizePreset === "fit"
                    ? `repeat(${computedCols}, minmax(0, 1fr))`
                    : sizePreset === "custom"
                    ? `repeat(auto-fill, minmax(${tileSize}px, 1fr))`
                    : sizePreset === "compact"
                    ? `repeat(auto-fill, minmax(36px, 1fr))`
                    : sizePreset === "standard"
                    ? `repeat(auto-fill, minmax(54px, 1fr))`
                    : `repeat(auto-fill, minmax(72px, 1fr))`,
                gap: tileSize < 36 ? "4px" : "6px",
              }}
              className="w-full"
            >
              {seats.filter(matchesFilter).map((seat, idx) => {
                const isTiny = tileSize < 34;
                const isSmall = tileSize >= 34 && tileSize < 46;
                const isMedium = tileSize >= 46 && tileSize < 62;
                const animDelay = isAppStarting ? `${Math.min(180, idx * 3)}ms` : undefined;
                const premiumTier = resolvePremiumSeatForNumber(
                  seat.seat_number,
                  settings?.website_config,
                  sections
                );

                return (
                  <button
                    key={seat.seat_id}
                    onClick={() => setSelected(seat)}
                    style={{
                      height: sizePreset === "fit" ? `${Math.max(26, tileSize)}px` : undefined,
                      minHeight: sizePreset !== "fit" ? `${tileSize}px` : undefined,
                      animationDelay: animDelay,
                    }}
                    title={`Seat #${seat.seat_number}${premiumTier ? ` • ⭐ ${premiumTier.name} (₹${premiumTier.price}/mo)` : ""} • ${
                      !seat.occupied
                        ? "Free (Available)"
                        : seat.is_overdue
                        ? `Due • ${seat.receipts?.[0]?.member?.name || "Student"}`
                        : isSeatDoubleShift(seat)
                        ? `2x Shift • ${seat.receipts?.map((r) => r.member?.name).filter(Boolean).join(" & ") || "2 Students"}`
                        : `${seat.status?.replace("_", " ") || "Occupied"} • ${seat.receipts?.[0]?.member?.name || "Student"}`
                    }`}
                    className={`${isAppStarting ? "animate-seat-start" : ""} ${
                      seatUiStyle === "cubicles"
                        ? "rounded-t-xs rounded-b-xl border-t-[3.5px] border-t-current/60 shadow-xs"
                        : seatUiStyle === "minimal"
                        ? "rounded-sm border-[1.5px] shadow-none"
                        : seatUiStyle === "capsules"
                        ? "rounded-full shadow-inner ring-1 ring-white/10"
                        : "rounded-lg sm:rounded-xl shadow-xs"
                    } flex flex-col items-center justify-center p-0.5 font-bold cursor-pointer transition-all duration-150 relative group ${seatColor(
                      seat
                    )}`}
                  >
                    {/* Modern Pods: Workstation top partition ridge */}
                    {seatUiStyle === "cubicles" && !isTiny && (
                      <span className="w-3.5 sm:w-5 h-0.5 rounded-full bg-current opacity-30 mt-0.5 mb-auto" />
                    )}

                    {/* Premium Seat star mark */}
                    {premiumTier && (
                      <span
                        className="absolute top-0.5 right-0.5 text-[8px] sm:text-[9px] leading-none text-amber-500 drop-shadow-xs pointer-events-none"
                        title={`⭐ ${premiumTier.name} (₹${premiumTier.price}/mo)`}
                      >
                        ★
                      </span>
                    )}

                    {/* Minimalist: Corner accent indicator dot */}
                    {seatUiStyle === "minimal" && !isTiny && !premiumTier && (isSeatDoubleShift(seat) || seat.is_overdue) && (
                      <span className="absolute top-0.5 right-0.5 w-1.5 h-1.5 rounded-full bg-current opacity-90" />
                    )}

                    <span
                      className={`leading-none ${
                        seatUiStyle === "minimal" ? "font-sans font-black tracking-tight" : "font-mono font-black"
                      } ${
                        isTiny
                          ? "text-[9px]"
                          : isSmall
                          ? "text-[11px]"
                          : isMedium
                          ? "text-xs"
                          : "text-sm"
                      }`}
                    >
                      {seat.seat_number}
                    </span>

                    {/* Status badges */}
                    {!isTiny && isSeatDoubleShift(seat) && seatUiStyle !== "minimal" && (
                      <span
                        className={`font-black uppercase tracking-tighter leading-none mt-0.5 ${
                          isSmall ? "text-[6px]" : "text-[8px]"
                        }`}
                      >
                        2x
                      </span>
                    )}
                    {!isTiny && seat.is_overdue && seatUiStyle !== "minimal" && (
                      <span
                        className={`font-black uppercase tracking-tighter leading-none mt-0.5 text-rose-600 dark:text-rose-400 ${
                          isSmall ? "text-[6px]" : "text-[8px]"
                        }`}
                      >
                        Due
                      </span>
                    )}
                    {isTiny && (isSeatDoubleShift(seat) || seat.is_overdue) && (
                      <span className="w-1 h-1 rounded-full bg-current mt-0.5" />
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Seat Details Modal */}
      {selected && (
        <div
          className="fixed inset-0 z-50 overflow-y-auto bg-black/75 backdrop-blur-xs p-3 sm:p-4 md:p-6 flex items-start sm:items-center justify-center animate-in fade-in"
          onClick={() => setSelected(null)}
        >
          <div
            className={`my-auto bg-card-bg border border-panel-border rounded-3xl ${
              selected.receipts && selected.receipts.length > 1 ? "max-w-4xl" : "max-w-lg"
            } w-full shadow-2xl relative overflow-hidden animate-in zoom-in-95 flex flex-col max-h-[calc(100vh-2rem)] sm:max-h-[92vh]`}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header: shrink-0 pinned at top so it never scrolls or gets cut off */}
            <div className="px-5 py-3.5 border-b border-panel-border bg-card-bg shrink-0 flex justify-between items-center gap-3">
              <div className="min-w-0 flex-1">
                <h2 className="text-xl font-black text-text-main flex items-center gap-2 truncate">
                  {(() => {
                    const hall = sections.find(
                      (sec) => selected.seat_number >= sec.from_seat && selected.seat_number <= sec.to_seat
                    );
                    const dispNum = hall?.restart_numbering
                      ? selected.seat_number - hall.from_seat + 1
                      : selected.seat_number;
                    return `Seat #${dispNum}`;
                  })()}
                </h2>
                <p className="text-[11px] text-text-muted mt-0.5 truncate">
                  Workspace details &middot; {library.name}
                </p>
              </div>
              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                <span
                  className={`px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full text-[9px] sm:text-[10px] uppercase font-black tracking-wider border text-center sm:whitespace-nowrap ${
                    !selected.occupied
                      ? "bg-emerald-100 text-emerald-950 border-emerald-400 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/30"
                      : selected.is_overdue || selected.status === "due"
                      ? "bg-blue-100 text-blue-950 border-blue-400 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/40"
                      : selected.status === "partial_due"
                      ? "bg-gradient-to-r from-blue-100 to-orange-100 text-blue-950 border-blue-400 dark:from-blue-500/20 dark:to-orange-500/20 dark:text-blue-300 dark:border-blue-400/50"
                      : isSeatFullDay(selected)
                      ? "bg-rose-100 text-rose-950 border-rose-400 dark:bg-rose-500/15 dark:text-rose-400 dark:border-rose-500/30"
                      : isSeatDoubleShift(selected)
                      ? "bg-purple-100 text-purple-950 border-purple-400 dark:bg-purple-500/15 dark:text-purple-300 dark:border-purple-500/35"
                      : "bg-orange-100 text-orange-950 border-orange-400 dark:bg-orange-500/15 dark:text-orange-400 dark:border-orange-500/25"
                  }`}
                >
                  {!selected.occupied
                    ? "🟢 Free (Available)"
                    : selected.is_overdue || selected.status === "due"
                    ? `🔵 Fees Due (${selected.receipts?.find((r) => r.is_overdue)?.days_overdue || 1}d overdue)`
                    : selected.status === "partial_due"
                    ? "Partial Due"
                    : isSeatFullDay(selected)
                    ? "🔴 Full Day (1 Person Full Day)"
                    : isSeatDoubleShift(selected)
                    ? "🟣 Multiple Shifts (Fully Occupied)"
                    : `🟠 Partially Filled • ${shiftLabel(selected.receipts[0]?.shift_type)} (Another Shift Can Be Added)`}
                </span>
                <button
                  onClick={() => setSelected(null)}
                  className="w-8 h-8 rounded-full bg-neutral-500/10 hover:bg-neutral-500/20 text-text-muted hover:text-text-main flex items-center justify-center text-sm font-bold cursor-pointer transition shrink-0"
                  title="Close popup (Esc)"
                >
                  ✕
                </button>
              </div>
            </div>

            {/* Content Body: compact and side-by-side for multiple shifts */}
            <div className="p-3.5 sm:p-4 overflow-y-auto flex-1 space-y-3 overscroll-contain">
              {/* Pre-mark / Edit Premium Seat Bar (works on both vacant & occupied seats) */}
              {(() => {
                const activePremium = resolvePremiumSeatForNumber(
                  selected.seat_number,
                  settings?.website_config,
                  sections
                );
                return (
                  <div className="rounded-2xl border border-amber-500/25 bg-amber-500/5 px-3.5 py-2.5 space-y-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2 text-xs font-bold text-text-main">
                        <span>⭐</span>
                        {activePremium ? (
                          <span>
                            {activePremium.name} &bull;{" "}
                            <span className="font-mono text-amber-700 dark:text-amber-300">
                              ₹{activePremium.price}/mo
                            </span>
                          </span>
                        ) : (
                          <span className="text-text-muted">Standard Seat</span>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        {!editingSeatPremium ? (
                          <>
                            <button
                              type="button"
                              onClick={() => setEditingSeatPremium(true)}
                              className="px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 border border-amber-500/30 text-[11px] font-bold transition cursor-pointer"
                            >
                              {activePremium ? "Edit Premium Price" : "⭐ Mark as Premium"}
                            </button>
                            {activePremium && (
                              <button
                                type="button"
                                disabled={savingSeatPremium}
                                onClick={() => handleSaveSeatPremium(false)}
                                className="px-2 py-1 rounded-lg text-[11px] font-bold text-rose-500 hover:bg-rose-500/10 transition cursor-pointer disabled:opacity-50"
                              >
                                Remove
                              </button>
                            )}
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setEditingSeatPremium(false)}
                            className="text-[11px] font-semibold text-text-muted hover:text-text-main cursor-pointer"
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    </div>

                    {editingSeatPremium && (
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
                        <input
                          type="text"
                          value={seatPremiumName}
                          onChange={(e) => setSeatPremiumName(e.target.value)}
                          placeholder="Label (e.g. Premium Seat)"
                          className="flex-1 px-2.5 py-1.5 rounded-lg bg-background border border-panel-border text-xs text-text-main"
                        />
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-bold text-text-muted">₹</span>
                          <input
                            type="number"
                            min={1}
                            value={seatPremiumPrice || ""}
                            onChange={(e) => setSeatPremiumPrice(Number(e.target.value) || 0)}
                            placeholder="1500"
                            className="w-24 px-2.5 py-1.5 rounded-lg bg-background border border-panel-border text-xs text-text-main font-mono"
                          />
                          <button
                            type="button"
                            disabled={savingSeatPremium}
                            onClick={() => handleSaveSeatPremium(true)}
                            className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold transition cursor-pointer disabled:opacity-50"
                          >
                            {savingSeatPremium ? "Saving..." : "Save ★"}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}

              {selected.occupied && selected.receipts && selected.receipts.length > 0 ? (
                <div className="space-y-3">
                  {/* Occupants: Side-by-Side 2 columns when dual seat */}
                  <div className={`grid ${selected.receipts.length > 1 ? "grid-cols-1 md:grid-cols-2" : "grid-cols-1"} gap-3`}>
                    {selected.receipts.map((r, idx) => {
                      const today = getTodayIST();
                      const diffTime = new Date(r.end_date).getTime() - new Date(today).getTime();
                      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
                      const isOverdue = r.is_overdue || diffDays < 0;
                      const daysOverdue = isOverdue ? Math.abs(diffDays) || r.days_overdue || 1 : 0;

                      return (
                        <div
                          key={r.receipt_no || idx}
                          className="bg-background border border-panel-border rounded-2xl p-3.5 relative shadow-xs flex flex-col justify-between space-y-2.5"
                        >
                          {/* Card Top: Shift Name & Overdue / Days Left status */}
                          <div className="flex items-center justify-between pb-2 border-b border-panel-border/40">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span
                                className={`w-2 h-2 rounded-full shrink-0 ${
                                  isSeatDoubleShift(selected)
                                    ? idx === 0
                                      ? "bg-purple-500"
                                      : "bg-indigo-500"
                                    : "bg-emerald-500"
                                }`}
                              />
                              <span className="text-xs font-black uppercase tracking-wider text-text-main truncate">
                                {selected.receipts.length > 1 ? `Shift ${idx + 1}: ` : ""}
                                {shiftLabel(r.shift_type, r.subscription_type)}
                              </span>
                            </div>
                            {isOverdue ? (
                              <span className="text-[10px] bg-blue-500/15 text-blue-700 dark:text-blue-300 px-2 py-0.5 rounded-full font-bold border border-blue-500/30 flex items-center gap-1 shrink-0">
                                <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse" />
                                {daysOverdue}d overdue
                              </span>
                            ) : diffDays === 0 ? (
                              <span className="text-[10px] bg-amber-500/15 text-amber-600 dark:text-amber-400 px-2 py-0.5 rounded-full font-bold shrink-0">
                                Expires Today
                              </span>
                            ) : (
                              <span className="text-[10px] bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 px-2 py-0.5 rounded-full font-bold shrink-0">
                                {diffDays}d left
                              </span>
                            )}
                          </div>

                          {/* Student Details List */}
                          <div className="space-y-1 text-xs">
                            <div className="flex justify-between items-center py-0.5 border-b border-panel-border/30">
                              <span className="text-text-muted text-[11px]">Name:</span>
                              <span className="font-bold text-text-main text-xs flex items-center gap-1.5">
                                {r.member?.name || "Student"}
                                <Link
                                  href={`/l/${slug}/members/${r.student_id}`}
                                  className="font-mono text-blue-600 dark:text-blue-400 font-bold hover:underline text-[11px]"
                                  title="View member profile"
                                >
                                  #{r.student_id}
                                </Link>
                              </span>
                            </div>

                            {r.member?.phone && (
                              <div className="flex justify-between items-center py-0.5 border-b border-panel-border/30">
                                <span className="text-text-muted text-[11px]">Phone:</span>
                                <span className="font-mono font-bold text-text-main text-[11px]">
                                  {r.member.phone}
                                </span>
                              </div>
                            )}

                            <div className="flex justify-between items-center py-0.5 border-b border-panel-border/30">
                              <span className="text-text-muted text-[11px]">Subscription:</span>
                              <span className="font-semibold text-text-main text-[11px]">
                                {r.subscription_type === "full_day"
                                  ? "Full day (6am–12am)"
                                  : `Half day (${shiftLabel(r.shift_type, r.subscription_type)})`}
                              </span>
                            </div>

                            <div className="flex justify-between items-center py-0.5 border-b border-panel-border/30">
                              <span className="text-text-muted text-[11px]">Sheets Desk:</span>
                              <span className="text-text-main font-medium text-[11px]">
                                {r.has_sheet ? "Included (₹300)" : "None"}
                              </span>
                            </div>

                            <div className="flex justify-between items-center py-0.5 border-b border-panel-border/30">
                              <span className="text-text-muted text-[11px]">Valid till:</span>
                              <span className="font-semibold text-text-main flex items-center gap-1.5 text-[11px]">
                                <span
                                  className={
                                    isOverdue
                                      ? "text-blue-600 dark:text-blue-400 font-bold"
                                      : "text-text-main"
                                  }
                                >
                                  {r.end_date}
                                </span>
                                {isOverdue ? (
                                  <span className="text-[9px] bg-blue-500/15 text-blue-600 dark:text-blue-400 px-1.5 py-0.2 rounded-full font-bold">
                                    {daysOverdue}d overdue
                                  </span>
                                ) : (
                                  <span className="text-[9px] bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 px-1.5 py-0.2 rounded-full font-bold">
                                    {diffDays}d left
                                  </span>
                                )}
                              </span>
                            </div>
                          </div>

                          {(() => {
                            const variance = computeFeeVariance(r.amount_paid, r.expected_amount);
                            if (!variance.hasVariance && !r.fee_note) return null;
                            return (
                              <div className="flex items-center justify-between gap-2 flex-wrap px-2.5 py-1.5 rounded-lg bg-neutral-500/10 border border-panel-border text-[11px]">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="font-mono font-bold text-text-main">Paid: ₹{r.amount_paid}</span>
                                  {r.expected_amount && (
                                    <span className="text-text-muted">(Std: ₹{r.expected_amount})</span>
                                  )}
                                  {variance.hasVariance && (
                                    <span
                                      className={`font-extrabold px-1.5 py-0.5 rounded text-[10px] ${
                                        variance.type === "less"
                                          ? "bg-amber-500/20 text-amber-700 dark:text-amber-300"
                                          : "bg-sky-500/20 text-sky-700 dark:text-sky-300"
                                      }`}
                                    >
                                      {variance.label}
                                    </span>
                                  )}
                                </div>
                                {r.fee_note && (
                                  <span className="text-[10px] text-text-muted italic truncate max-w-[200px]" title={r.fee_note}>
                                    Note: {r.fee_note}
                                  </span>
                                )}
                              </div>
                            );
                          })()}

                          {/* Action Buttons Row */}
                          <div className="pt-1 flex gap-1.5 flex-wrap items-center">
                            {/* Renew */}
                            <Link
                              href={getRenewUrl(r)}
                              className="bg-rose-600 hover:bg-rose-500 text-white text-[11px] px-2.5 py-1 rounded-lg font-bold shadow-xs transition hover:-translate-y-0.5 cursor-pointer"
                            >
                              Renew
                            </Link>

                            {/* Vacate */}
                            <button
                              disabled={vacating === r.receipt_no}
                              onClick={() =>
                                setVacateModalTarget({
                                  receiptNo: r.receipt_no,
                                  info: {
                                    studentName: r.member?.name || "Student",
                                    seatNumber: selected.seat_number,
                                    studentPhone: r.member?.phone,
                                    shiftLabel: getShiftDisplayLabel(
                                      r.shift_type,
                                      r.subscription_type,
                                      settings?.shifts_config && settings.shifts_config.length > 0 ? settings.shifts_config : DEFAULT_SHIFTS
                                    ),
                                    daysOverdue: r.days_overdue,
                                    amountPaid: r.amount_paid,
                                    endDate: r.end_date,
                                  },
                                })
                              }
                              className={`${
                                isOverdue
                                  ? "bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/30"
                                  : "bg-panel-bg hover:bg-neutral-200 dark:hover:bg-neutral-800 text-text-muted hover:text-red-500 border border-panel-border"
                              } text-[11px] px-2.5 py-1 rounded-lg font-bold transition cursor-pointer disabled:opacity-50`}
                            >
                              {vacating === r.receipt_no
                                ? "Vacating..."
                                : isOverdue
                                ? "Vacate Seat"
                                : "Vacate"}
                            </button>

                            {/* Edit Plan */}
                            <button
                              onClick={() =>
                                setEditingReceipt({
                                  receipt_no: r.receipt_no,
                                  student_id: r.student_id,
                                  student_name: r.member?.name,
                                  student_phone: r.member?.phone,
                                  aadhar_no: r.member?.aadhar_no,
                                  seat_id: selected.seat_id,
                                  seat_number: selected.seat_number,
                                  subscription_type: r.subscription_type,
                                  shift_type: r.shift_type,
                                  has_sheet: r.has_sheet,
                                  amount_paid: r.amount_paid,
                                  expected_amount: r.expected_amount ?? null,
                                  fee_note: r.fee_note ?? null,
                                  start_date: r.start_date,
                                  end_date: r.end_date,
                                })
                              }
                              className="bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-400 border border-amber-500/20 text-[11px] px-2.5 py-1 rounded-lg font-bold transition cursor-pointer"
                              title="Owner: Edit plan, dates, or fees"
                            >
                              ✏️ Edit Plan
                            </button>

                            {/* Digital Pass */}
                            <Link
                              href={`/receipts/${r.receipt_no}`}
                              className="bg-panel-bg hover:bg-neutral-200 dark:hover:bg-neutral-800 text-text-details border border-panel-border text-[11px] px-2.5 py-1 rounded-lg font-bold transition flex items-center gap-1"
                            >
                              🎟️ Pass
                            </Link>

                            {/* Overdue UPI QR & WhatsApp triggers */}
                            {isOverdue && (
                              <>
                                <button
                                  onClick={() => {
                                    setSelectedUpiCandidate({
                                      receipt_no: r.receipt_no,
                                      student_id: r.student_id,
                                      student_name: r.member?.name || "Student",
                                      student_phone: r.member?.phone || null,
                                      seat_number: selected.seat_number,
                                      shift_type: r.shift_type,
                                      subscription_type: r.subscription_type,
                                      amount_paid: r.amount_paid,
                                      end_date: r.end_date,
                                      days_overdue: daysOverdue,
                                    });
                                  }}
                                  className="px-2 py-1 rounded-lg bg-blue-600/15 hover:bg-blue-600/25 text-blue-700 dark:text-blue-400 border border-blue-500/30 text-[11px] font-bold transition flex items-center gap-1 cursor-pointer"
                                  title="Instant Dynamic UPI Intent & QR Code"
                                >
                                  ⚡ UPI QR
                                </button>

                                {r.member?.phone && (() => {
                                  const matchedPremiumTier = resolvePremiumSeatForNumber(
                                    selected.seat_number,
                                    settings?.website_config,
                                    sections
                                  );
                                  return (
                                  <a
                                    href={`https://wa.me/91${r.member.phone
                                      .replace(/[^0-9]/g, "")
                                      .slice(-10)}?text=${encodeURIComponent(
                                      generateDueFeeWhatsAppMessage({
                                        studentName: r.member.name,
                                        studentPhone: r.member.phone,
                                        seatNumber: formatSeatForWhatsApp(
                                          selected.seat_number,
                                          sections,
                                          r.shift_type
                                        ),
                                        shiftName: shiftLabel(r.shift_type, r.subscription_type),
                                        daysOverdue: daysOverdue,
                                        expiryDate: r.end_date,
                                        amountDue: matchedPremiumTier ? matchedPremiumTier.price : r.amount_paid,
                                        libraryName: library.name,
                                        upiId: library.upi_id || (slug === "target-library" ? "targetlibrary@upi" : "library@upi"),
                                        upiName: library.upi_name || library.name,
                                        digitalPassUrl: receiptAbsoluteUrl(r.receipt_no),
                                        premiumTierName: matchedPremiumTier?.name || null,
                                      })
                                    )}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="px-2 py-1 rounded-lg bg-emerald-600/15 hover:bg-emerald-600/25 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 text-[11px] font-bold transition flex items-center gap-1 cursor-pointer"
                                    title="Send WhatsApp payment reminder"
                                  >
                                    💬 WhatsApp
                                  </a>
                                  );
                                })()}
                              </>
                            )}

                            {/* History */}
                            <Link
                              href={`/l/${slug}/members/${r.student_id}`}
                              className="text-text-muted hover:text-rose-500 dark:hover:text-rose-400 text-[11px] font-bold underline flex items-center ml-auto transition-colors"
                            >
                              History &rarr;
                            </Link>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* If seat has room for another non-overlapping shift */}
                  {(() => {
                    const activeOnly = selected.receipts.filter((r) => !r.is_overdue);
                    const available = sortShiftsChronologically(
                      getAvailableShiftsForSeat(
                        activeOnly,
                        settings.shifts_config || DEFAULT_SHIFTS
                      )
                    );
                    if (available.length === 0) return null;

                    return (
                      <div className="bg-orange-500/10 border border-orange-500/30 rounded-2xl p-3 text-center space-y-2">
                        <p className="text-xs text-orange-700 dark:text-orange-300 font-bold">
                          🟠 Seat is partially filled &mdash; you can fill another non-overlapping shift ({available.length} slot{available.length === 1 ? "" : "s"} available):
                        </p>
                        <div className="flex flex-wrap gap-2 justify-center">
                          {available.map((av) => (
                            <Link
                              key={av.id}
                              href={`/l/${slug}/new-receipt?seat_number=${selected.seat_number}&subscription_type=half_day&shift_type=${av.id}`}
                              className="bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] px-3.5 py-1.5 rounded-xl font-bold transition shadow-sm cursor-pointer"
                            >
                              + {getShiftNameWithTiming(av)} • ₹{av.base_price}
                            </Link>
                          ))}
                        </div>
                      </div>
                    );
                  })()}
                </div>
              ) : (
                <div className="space-y-3 py-2">
                  <p className="text-text-muted text-xs">
                    This seat is completely unoccupied for all shifts.
                  </p>
                  <div className="flex flex-col gap-2">
                    {(() => {
                      const fullShift = (settings.shifts_config || DEFAULT_SHIFTS).find((s) => s.id === "full_day");
                      if (!fullShift) return null;
                      return (
                        <Link
                          href={`/l/${slug}/new-receipt?seat_number=${selected.seat_number}&subscription_type=full_day`}
                          className="block text-center bg-rose-600 hover:bg-rose-500 text-white text-xs py-2 rounded-xl font-bold shadow-md shadow-rose-600/20 transition hover:-translate-y-0.5 cursor-pointer"
                        >
                          Assign {getShiftNameWithTiming(fullShift)} (₹{fullShift.base_price} / ₹{fullShift.sheet_price} with sheet)
                        </Link>
                      );
                    })()}
                    <div className="flex flex-wrap gap-2">
                      {sortShiftsChronologically(settings.shifts_config || DEFAULT_SHIFTS)
                        .filter((s) => s.id !== "full_day")
                        .map((s) => (
                          <Link
                            key={s.id}
                            href={`/l/${slug}/new-receipt?seat_number=${selected.seat_number}&subscription_type=half_day&shift_type=${s.id}`}
                            className="flex-1 min-w-[130px] text-center bg-card-bg border border-panel-border hover:border-emerald-500 hover:bg-emerald-500/10 text-text-main text-[11px] py-2 px-2.5 rounded-xl font-bold shadow-xs transition hover:-translate-y-0.5 cursor-pointer"
                          >
                            <div>{getShiftNameWithTiming(s)}</div>
                            <div className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold">₹{s.base_price}/mo</div>
                          </Link>
                        ))}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer: shrink-0 pinned at bottom */}
            <div className="px-5 py-2.5 border-t border-panel-border bg-card-bg shrink-0 flex justify-end">
              <button
                onClick={() => setSelected(null)}
                className="bg-panel-bg hover:bg-neutral-200 dark:hover:bg-neutral-800 text-text-details border border-panel-border px-3.5 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer"
              >
                Close Layout
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Receipt Modal */}
      {editingReceipt && (
        <EditReceiptModal
          isOpen={!!editingReceipt}
          receipt={editingReceipt}
          onClose={() => setEditingReceipt(null)}
          onSuccess={() => {
            setEditingReceipt(null);
            setSelected(null);
            fetchSeats();
          }}
          shiftsConfig={settings.shifts_config || DEFAULT_SHIFTS}
          slug={slug}
        />
      )}

      {/* Dynamic UPI Modal for Overdue Payments */}
      {selectedUpiCandidate && (
        <DynamicUpiModal
          isOpen={!!selectedUpiCandidate}
          onClose={() => setSelectedUpiCandidate(null)}
          candidate={{
            ...selectedUpiCandidate,
            seat_label: String(
              formatSeatForWhatsApp(
                selectedUpiCandidate.seat_number,
                sections,
                selectedUpiCandidate.shift_type
              )
            ),
          }}
          library={{
            name: library.name,
            slug: library.slug,
            upi_id: library.upi_id || (slug === "target-library" ? "targetlibrary@upi" : "library@upi"),
            upi_name: library.upi_name || library.name,
          }}
          shiftLabel={shiftLabel(selectedUpiCandidate.shift_type, selectedUpiCandidate.subscription_type)}
        />
      )}

      {/* Instant Early Subscription Payment Modal */}
      <SubscriptionPaymentModal
        isOpen={showPayEarlyModal}
        onClose={() => setShowPayEarlyModal(false)}
        library={library}
        onSuccess={loadInfo}
      />

      {/* Floating / Flexible Students (Daily Vacancy Access) Modal */}
      {showFloatingModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-card-bg border border-panel-border rounded-3xl p-6 max-w-2xl w-full shadow-2xl space-y-4 max-h-[85vh] flex flex-col">
            <div className="flex items-start justify-between border-b border-panel-border pb-3">
              <div className="flex items-center gap-2.5">
                <span className="p-2 rounded-xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 text-lg">
                  🌐
                </span>
                <div>
                  <h2 className="text-base font-black text-foreground">
                    Floating Students (Daily Vacancy Access)
                  </h2>
                  <p className="text-xs text-text-muted">
                    {floatingStudents.length} active student{floatingStudents.length === 1 ? "" : "s"} enrolled without fixed desk reservations
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowFloatingModal(false)}
                className="p-1.5 rounded-xl text-text-muted hover:text-foreground hover:bg-neutral-500/10 transition cursor-pointer text-sm"
              >
                ✕
              </button>
            </div>

            <div className="bg-indigo-500/10 border border-indigo-500/20 rounded-2xl p-3 text-xs text-indigo-950 dark:text-indigo-200">
              <p className="font-bold flex items-center gap-1.5 text-indigo-700 dark:text-indigo-400">
                <span>💡</span> Librarian Operational Workflow:
              </p>
              <p className="mt-1 leading-relaxed text-[11px] text-text-muted">
                These students have paid their fees and are fully registered, but do not own a fixed seat. When they arrive, glance at the matrix to find seats that are <strong>🟢 Free</strong> or where students are absent today, and allot them that seat for this study session.
              </p>
            </div>

            <div className="flex-1 overflow-y-auto pr-1">
              {onboardFloatingTarget ? (
                <div className="bg-background border border-panel-border rounded-2xl p-4 space-y-4">
                  <div className="flex items-center justify-between border-b border-panel-border pb-2.5">
                    <div>
                      <div className="text-xs font-black text-indigo-600 dark:text-indigo-400 uppercase tracking-wider">
                        Move to Permanent Seat
                      </div>
                      <div className="text-sm font-black text-foreground mt-0.5">
                        {onboardFloatingTarget.members?.name || "Student"}{" "}
                        <span className="font-mono text-xs text-text-muted">#{onboardFloatingTarget.student_id}</span>
                      </div>
                      <div className="text-[11px] text-text-muted">
                        Floating Pass #{onboardFloatingTarget.receipt_no} • Valid until {onboardFloatingTarget.end_date}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setOnboardFloatingTarget(null);
                        setOnboardError(null);
                      }}
                      className="text-xs font-bold text-text-muted hover:text-foreground px-2.5 py-1 rounded-lg border border-panel-border cursor-pointer"
                    >
                      ← Back
                    </button>
                  </div>

                  {onboardError && (
                    <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-600 dark:text-rose-400 font-medium">
                      ⚠️ {onboardError}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    {sections.length > 0 && (
                      <div>
                        <label className="block font-bold text-text-muted mb-1">Classroom / Hall *</label>
                        <select
                          value={onboardHallId || sections[0]?.id || ""}
                          onChange={(e) => {
                            setOnboardHallId(e.target.value);
                            setOnboardSeatNumber("");
                          }}
                          className="w-full bg-input-bg border border-panel-border rounded-xl px-3 py-2 font-semibold text-foreground outline-none focus:border-indigo-500"
                        >
                          {sections.map((sec) => {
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
                      <label className="block font-bold text-text-muted mb-1">Permanent Seat (Free) *</label>
                      <select
                        value={onboardSeatNumber}
                        onChange={(e) => setOnboardSeatNumber(e.target.value)}
                        className="w-full bg-input-bg border border-panel-border rounded-xl px-3 py-2 font-mono font-bold text-foreground outline-none focus:border-indigo-500"
                      >
                        <option value="">-- Select Free Seat --</option>
                        {(() => {
                          const activeHall = sections.find((s) => s.id === (onboardHallId || sections[0]?.id));
                          const hallSeats = seats
                            .filter((s) => !s.occupied)
                            .filter((s) =>
                              activeHall ? s.seat_number >= activeHall.from_seat && s.seat_number <= activeHall.to_seat : true
                            );
                          return hallSeats.map((s) => {
                            const disp = activeHall?.restart_numbering
                              ? s.seat_number - activeHall.from_seat + 1
                              : s.seat_number;
                            return (
                              <option key={s.seat_id} value={String(s.seat_number)}>
                                Seat #{disp}{activeHall?.restart_numbering ? ` (Desk #${s.seat_number})` : ""}
                              </option>
                            );
                          });
                        })()}
                      </select>
                    </div>

                    <div>
                      <label className="block font-bold text-text-muted mb-1">Subscription Plan</label>
                      <select
                        value={onboardSubType}
                        onChange={(e) => setOnboardSubType(e.target.value as "full_day" | "half_day")}
                        className="w-full bg-input-bg border border-panel-border rounded-xl px-3 py-2 font-semibold text-foreground outline-none focus:border-indigo-500"
                      >
                        <option value="full_day">Full Day</option>
                        <option value="half_day">Half Day / Shift</option>
                      </select>
                    </div>

                    {onboardSubType === "half_day" && (
                      <div>
                        <label className="block font-bold text-text-muted mb-1">Shift Window</label>
                        <select
                          value={onboardShiftId}
                          onChange={(e) => setOnboardShiftId(e.target.value)}
                          className="w-full bg-input-bg border border-panel-border rounded-xl px-3 py-2 font-semibold text-foreground outline-none focus:border-indigo-500"
                        >
                          {(settings.shifts_config || [])
                            .filter((s) => s.id !== "full_day")
                            .map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.name} ({s.start_time}–{s.end_time})
                              </option>
                            ))}
                        </select>
                      </div>
                    )}

                    <div>
                      <label className="block font-bold text-text-muted mb-1">Extra Fee Collected (₹)</label>
                      <input
                        type="number"
                        min={0}
                        value={onboardAmount}
                        onChange={(e) => setOnboardAmount(e.target.value)}
                        className="w-full bg-input-bg border border-panel-border rounded-xl px-3 py-2 font-mono font-bold text-foreground outline-none focus:border-indigo-500"
                      />
                    </div>

                    <div>
                      <label className="block font-bold text-text-muted mb-1">Payment Mode</label>
                      <select
                        value={onboardPaymentMode}
                        onChange={(e) => setOnboardPaymentMode(e.target.value as "cash" | "online")}
                        className="w-full bg-input-bg border border-panel-border rounded-xl px-3 py-2 font-semibold text-foreground outline-none focus:border-indigo-500"
                      >
                        <option value="cash">Cash</option>
                        <option value="online">Online / UPI</option>
                      </select>
                    </div>
                  </div>

                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={async () => {
                        if (!onboardSeatNumber) {
                          setOnboardError("Please select a permanent seat number.");
                          return;
                        }
                        setOnboardingFloating(true);
                        setOnboardError(null);
                        try {
                          const matchedSeat = seats.find((s) => String(s.seat_number) === onboardSeatNumber);
                          const res = await fetch("/api/receipts", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                              slug,
                              student_id: onboardFloatingTarget.student_id,
                              seat_id: matchedSeat?.seat_id,
                              seat_number: Number(onboardSeatNumber),
                              subscription_type: onboardSubType,
                              shift_type: onboardSubType === "half_day" ? onboardShiftId : null,
                              has_sheet: false,
                              amount_paid: Number(onboardAmount) || 0,
                              payment_mode: onboardPaymentMode,
                              start_date: getTodayIST(),
                              end_date: onboardFloatingTarget.end_date,
                              vacate_floating_receipt_no: onboardFloatingTarget.receipt_no,
                            }),
                          });
                          const data = await res.json();
                          if (!res.ok) throw new Error(data.error || "Failed to onboard student permanently");
                          setOnboardFloatingTarget(null);
                          setOnboardSeatNumber("");
                          await Promise.all([fetchSeats(), fetchFloatingStudents()]);
                        } catch (err: unknown) {
                          setOnboardError(err instanceof Error ? err.message : "Failed to move student");
                        } finally {
                          setOnboardingFloating(false);
                        }
                      }}
                      disabled={onboardingFloating}
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold shadow-sm transition cursor-pointer disabled:opacity-50"
                    >
                      {onboardingFloating ? "Moving to Main Desk..." : "✓ Confirm & Move to Main Desk"}
                    </button>
                  </div>
                </div>
              ) : floatingStudents.length === 0 ? (
                <div className="p-8 text-center text-xs text-text-muted">
                  No active floating students registered right now.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {floatingStudents.map((st: any, idx: number) => (
                    <div
                      key={st.receipt_no}
                      className="rounded-t-xs rounded-b-xl border border-indigo-500/30 border-t-[3.5px] border-t-indigo-500 bg-indigo-500/5 p-3.5 flex flex-col justify-between gap-2.5 shadow-2xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 font-mono text-[10px] font-black">
                              DESK F-{idx + 1}
                            </span>
                            <span className="font-mono text-[10px] text-text-muted">
                              #{st.student_id}
                            </span>
                          </div>
                          <div className="font-black text-foreground text-sm mt-1">
                            {st.members?.name || "Student"}
                          </div>
                        </div>
                        <div className="text-right font-mono shrink-0">
                          <span className="font-black text-emerald-600 dark:text-emerald-400 text-xs">
                            ₹{st.amount_paid}
                          </span>
                          <span className="block text-[9px] text-text-muted uppercase font-bold">
                            {st.payment_mode}
                          </span>
                        </div>
                      </div>

                      <div className="text-[11px] text-text-muted space-y-0.5">
                        {st.members?.phone && (
                          <div>
                            <a href={`tel:${st.members.phone}`} className="hover:underline hover:text-rose-500">
                              📞 {st.members.phone}
                            </a>
                          </div>
                        )}
                        <div>Valid: {st.start_date} &rarr; {st.end_date}</div>
                      </div>

                      <div className="flex items-center gap-2 pt-1 border-t border-indigo-500/15">
                        <button
                          type="button"
                          onClick={() => {
                            setOnboardFloatingTarget(st);
                            setOnboardHallId(sections[0]?.id || "");
                            setOnboardSeatNumber("");
                            setOnboardAmount("0");
                            setOnboardError(null);
                          }}
                          className="flex-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] transition cursor-pointer text-center"
                        >
                          Onboard Permanently →
                        </button>
                        <Link
                          href={`/receipts/${st.receipt_no}`}
                          target="_blank"
                          className="px-2.5 py-1.5 rounded-lg border border-panel-border hover:bg-neutral-500/10 font-bold text-[11px] transition text-text-main shrink-0"
                        >
                          Pass
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-panel-border flex justify-between items-center text-xs">
              <Link
                href={`/l/${encodeURIComponent(slug)}/new-receipt?mode=floating`}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold transition shadow-sm"
              >
                + Admit Floating Student
              </Link>
              <button
                onClick={() => setShowFloatingModal(false)}
                className="px-4 py-2 rounded-xl border border-panel-border text-text-muted hover:text-foreground font-semibold transition cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Student Fee Analytics (Pending / Advance / Overdue) Modal */}
      {showFeeAnalyticsModal && (() => {
        type FeeAnalyticsRow = {
          key: string;
          receipt_no: number;
          student_id?: number;
          name: string;
          phone?: string | null;
          seatLabel: string;
          amount_paid: number;
          expected_amount: number;
          fee_note?: string | null;
          end_date: string;
          kind: "pending" | "advance" | "overdue";
          diffAmount: number;
          daysOverdue?: number;
        };

        const rows: FeeAnalyticsRow[] = [];

        for (const s of seats) {
          const hall = sections.find((sec) => s.seat_number >= sec.from_seat && s.seat_number <= sec.to_seat);
          const dispNum = hall?.restart_numbering ? s.seat_number - hall.from_seat + 1 : s.seat_number;
          const seatLabel = hall ? `${hall.name} • Seat #${dispNum}` : `Seat #${dispNum}`;

          for (const r of s.receipts || []) {
            const variance = computeFeeVariance(r.amount_paid, r.expected_amount);
            if (variance.type === "less") {
              rows.push({
                key: `p-${r.receipt_no}`,
                receipt_no: r.receipt_no,
                student_id: r.member?.student_id,
                name: r.member?.name || "Student",
                phone: r.member?.phone,
                seatLabel,
                amount_paid: Number(r.amount_paid) || 0,
                expected_amount: Number(r.expected_amount) || Number(r.amount_paid) || 0,
                fee_note: r.fee_note,
                end_date: r.end_date,
                kind: "pending",
                diffAmount: variance.absDiff,
              });
            } else if (variance.type === "more") {
              rows.push({
                key: `a-${r.receipt_no}`,
                receipt_no: r.receipt_no,
                student_id: r.member?.student_id,
                name: r.member?.name || "Student",
                phone: r.member?.phone,
                seatLabel,
                amount_paid: Number(r.amount_paid) || 0,
                expected_amount: Number(r.expected_amount) || Number(r.amount_paid) || 0,
                fee_note: r.fee_note,
                end_date: r.end_date,
                kind: "advance",
                diffAmount: variance.absDiff,
              });
            }
            if (r.is_overdue) {
              rows.push({
                key: `o-${r.receipt_no}`,
                receipt_no: r.receipt_no,
                student_id: r.member?.student_id,
                name: r.member?.name || "Student",
                phone: r.member?.phone,
                seatLabel,
                amount_paid: Number(r.amount_paid) || 0,
                expected_amount: Number(r.expected_amount) || Number(r.amount_paid) || 0,
                fee_note: r.fee_note,
                end_date: r.end_date,
                kind: "overdue",
                diffAmount: Number(r.amount_paid) || 0,
                daysOverdue: r.days_overdue,
              });
            }
          }
        }

        for (const st of floatingStudents) {
          const variance = computeFeeVariance(st.amount_paid, st.expected_amount);
          if (variance.type === "less" || variance.type === "more") {
            rows.push({
              key: `f-${st.receipt_no}`,
              receipt_no: st.receipt_no,
              student_id: st.student_id,
              name: st.members?.name || "Student",
              phone: st.members?.phone,
              seatLabel: "Floating Pass",
              amount_paid: Number(st.amount_paid) || 0,
              expected_amount: Number(st.expected_amount) || Number(st.amount_paid) || 0,
              fee_note: st.fee_note,
              end_date: st.end_date,
              kind: variance.type === "less" ? "pending" : "advance",
              diffAmount: variance.absDiff,
            });
          }
        }

        const pendingRows = rows.filter((r) => r.kind === "pending");
        const advanceRows = rows.filter((r) => r.kind === "advance");
        const overdueRows = rows.filter((r) => r.kind === "overdue");

        const totalPendingAmt = pendingRows.reduce((s, r) => s + r.diffAmount, 0);
        const totalAdvanceAmt = advanceRows.reduce((s, r) => s + r.diffAmount, 0);
        const totalOverdueAmt = overdueRows.reduce((s, r) => s + r.diffAmount, 0);

        const visibleRows =
          feeAnalyticsTab === "pending"
            ? pendingRows
            : feeAnalyticsTab === "advance"
            ? advanceRows
            : feeAnalyticsTab === "overdue"
            ? overdueRows
            : rows;

        return (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-card-bg border border-panel-border rounded-3xl p-6 max-w-3xl w-full shadow-2xl space-y-4 max-h-[85vh] flex flex-col">
              <div className="flex items-start justify-between border-b border-panel-border pb-3">
                <div className="flex items-center gap-2.5">
                  <span className="p-2 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 text-lg">
                    🟡
                  </span>
                  <div>
                    <h2 className="text-base font-black text-foreground">
                      Student Fee Status &amp; Analytics
                    </h2>
                    <p className="text-xs text-text-muted">
                      Live breakdown of students with pending balances, advance payments, and overdue renewals
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setShowFeeAnalyticsModal(false)}
                  className="p-1.5 rounded-xl text-text-muted hover:text-foreground hover:bg-neutral-500/10 transition cursor-pointer text-sm"
                >
                  ✕
                </button>
              </div>

              {/* Analytics Summary Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/30">
                  <div className="text-[10px] font-extrabold uppercase text-amber-700 dark:text-amber-400">
                    Pending Balance ({pendingRows.length})
                  </div>
                  <div className="text-lg font-black font-mono text-amber-900 dark:text-amber-300 mt-0.5">
                    ₹{totalPendingAmt.toLocaleString("en-IN")}
                  </div>
                </div>
                <div className="p-3 rounded-2xl bg-teal-500/10 border border-teal-500/30">
                  <div className="text-[10px] font-extrabold uppercase text-teal-700 dark:text-teal-400">
                    Advance / Extra Paid ({advanceRows.length})
                  </div>
                  <div className="text-lg font-black font-mono text-teal-900 dark:text-teal-300 mt-0.5">
                    +₹{totalAdvanceAmt.toLocaleString("en-IN")}
                  </div>
                </div>
                <div className="p-3 rounded-2xl bg-blue-500/10 border border-blue-500/30">
                  <div className="text-[10px] font-extrabold uppercase text-blue-700 dark:text-blue-400">
                    Overdue Renewals ({overdueRows.length})
                  </div>
                  <div className="text-lg font-black font-mono text-blue-900 dark:text-blue-300 mt-0.5">
                    ₹{totalOverdueAmt.toLocaleString("en-IN")}
                  </div>
                </div>
              </div>

              {/* Filter Tabs */}
              <div className="flex flex-wrap gap-1.5 text-xs">
                {[
                  { id: "all", label: `All (${rows.length})` },
                  { id: "pending", label: `Pending (${pendingRows.length})` },
                  { id: "advance", label: `Advance (${advanceRows.length})` },
                  { id: "overdue", label: `Overdue (${overdueRows.length})` },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFeeAnalyticsTab(tab.id as any)}
                    className={`px-3 py-1.5 rounded-xl font-bold border transition cursor-pointer ${
                      feeAnalyticsTab === tab.id
                        ? "bg-amber-600 text-white border-amber-600"
                        : "bg-background border-panel-border text-text-muted hover:text-foreground"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* List */}
              <div className="flex-1 overflow-y-auto space-y-2 pr-1">
                {visibleRows.length === 0 ? (
                  <div className="p-8 text-center text-xs text-text-muted">
                    No students in this category right now. All fees are settled!
                  </div>
                ) : (
                  visibleRows.map((item) => (
                    <div
                      key={item.key}
                      className="p-3 rounded-2xl bg-background border border-panel-border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs"
                    >
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-black text-foreground text-sm">{item.name}</span>
                          {item.student_id && (
                            <span className="font-mono text-[10px] bg-neutral-500/10 px-1.5 py-0.5 rounded text-text-muted">
                              #{item.student_id}
                            </span>
                          )}
                          <span className="text-[11px] font-semibold text-text-muted">{item.seatLabel}</span>
                        </div>
                        <div className="text-[11px] text-text-muted flex items-center gap-3 flex-wrap mt-0.5">
                          <span>Paid: <strong className="text-foreground font-mono">₹{item.amount_paid}</strong> / Expected: <strong className="font-mono">₹{item.expected_amount}</strong></span>
                          {item.phone && (
                            <a href={`tel:${item.phone}`} className="hover:underline hover:text-rose-500">
                              📞 {item.phone}
                            </a>
                          )}
                          {item.fee_note && <span className="italic">Note: {item.fee_note}</span>}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`px-2.5 py-1 rounded-lg font-extrabold text-[11px] font-mono ${
                            item.kind === "pending"
                              ? "bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30"
                              : item.kind === "advance"
                              ? "bg-teal-500/15 text-teal-700 dark:text-teal-300 border border-teal-500/30"
                              : "bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-500/30"
                          }`}
                        >
                          {item.kind === "pending"
                            ? `₹${item.diffAmount} Pending`
                            : item.kind === "advance"
                            ? `+₹${item.diffAmount} Advance`
                            : `${item.daysOverdue || 1}d Overdue`}
                        </span>
                        <Link
                          href={`/receipts/${item.receipt_no}`}
                          target="_blank"
                          className="px-2.5 py-1 rounded-lg border border-panel-border hover:bg-neutral-500/10 font-bold text-[11px] text-text-main"
                        >
                          Pass →
                        </Link>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="pt-3 border-t border-panel-border flex justify-end">
                <button
                  onClick={() => setShowFeeAnalyticsModal(false)}
                  className="px-4 py-2 rounded-xl border border-panel-border text-text-muted hover:text-foreground font-semibold text-xs transition cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Vacate Final Warning Confirmation Modal */}
      <VacateConfirmModal
        isOpen={!!vacateModalTarget}
        onClose={() => setVacateModalTarget(null)}
        isVacating={vacating !== null}
        candidate={vacateModalTarget ? vacateModalTarget.info : null}
        onConfirm={(mode) => {
          if (vacateModalTarget) {
            handleVacateSeat(vacateModalTarget.receiptNo, mode || "vacate");
          }
        }}
      />
      <StickyNotesBoard slug={slug} />
    </div>
  );
}
