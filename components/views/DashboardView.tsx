"use client";

import { useEffect, useState, Suspense } from "react";
import useSWR from "swr";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { getStoredSession, setStoredSession, isSuperAdminAuthenticated, isOwnerAuthorizedForSlug } from "@/lib/auth";
import { getShiftDisplayLabel } from "@/lib/shifts";
import { DEFAULT_SHIFTS } from "@/lib/tenant";
import { fetchLibrarySettingsCached } from "@/lib/clientTenantCache";
import { ShiftConfig } from "@/lib/types";

interface Stats {
  totalSeats: number;
  occupied: number;
  free: number;
  floatingCount?: number;
  expiringSoon: number;
  dueFeesCount?: number;
  monthRevenue: number;
  lifetimeRevenue: number;
  pendingVerificationRevenue?: number;
  pendingVerificationCount?: number;
  activeMonthlyRevenue: number;
  revenueTrend: { month: string; revenue: number }[];
  monthlyBreakdown: { month: string; total: number; count: number }[];
  shiftCounts: { full_day: number; shift_1: number; shift_2: number; shift_3: number };
  shiftBreakdown?: { id: string; name: string; count: number }[];
  hourlyOccupancy: { period: string; count: number }[];
}

export function DashboardInner({ tenantSlug }: { tenantSlug?: string }) {
  const searchParams = useSearchParams();
  const slug = tenantSlug || searchParams.get("slug") || getStoredSession()?.librarySlug || "target-library";

  const [stats, setStats] = useState<Stats | null>(null);
  const [shiftsConfig, setShiftsConfig] = useState<ShiftConfig[]>(DEFAULT_SHIFTS);
  const [seats, setSeats] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState<"free" | "partial" | "full" | "double">("free");
  const [activeDashboardTab, setActiveDashboardTab] = useState<"overview" | "logs">("overview");
  const [loadingSeats, setLoadingSeats] = useState(true);
  const [hoveredPoint, setHoveredPoint] = useState<any | null>(null);

  // Owner Authentication States
  const [ownerPassword, setOwnerPassword] = useState("");
  const [showOwnerPassword, setShowOwnerPassword] = useState(false);
  const [isOwnerAuthenticated, setIsOwnerAuthenticated] = useState(false);
  const [ownerError, setOwnerError] = useState("");
  const [checkingOwner, setCheckingOwner] = useState(true);

  useEffect(() => {
    const isSuper = isSuperAdminAuthenticated();
    const isOwnerAuth = isOwnerAuthorizedForSlug(slug);
    const session = getStoredSession();
    const ownerAuth = sessionStorage.getItem("target_lib_owner_auth") || localStorage.getItem("target_lib_owner_auth");
    const isValid =
      isSuper ||
      isOwnerAuth ||
      session.role === "owner" ||
      session.role === "superadmin" ||
      session.isMaster ||
      ownerAuth === "true";

    setIsOwnerAuthenticated(Boolean(isValid));
    setCheckingOwner(false);
  }, [slug]);

  const fetchWithAuth = async (url: string) => {
    const session = getStoredSession();
    const authHeaders: Record<string, string> = {};
    if (session?.token) authHeaders["Authorization"] = `Bearer ${session.token}`;
    const res = await fetch(url, {
      headers: authHeaders,
      credentials: "same-origin",
      cache: "no-store",
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      const err = new Error(errData.error || `Request failed (${res.status})`) as Error & { status?: number };
      err.status = res.status;
      throw err;
    }
    return res.json();
  };

  const {
    data: statsData,
    error: statsError,
    isValidating: statsValidating,
    mutate: mutateStats,
  } = useSWR(
    isOwnerAuthenticated ? `/api/dashboard?slug=${encodeURIComponent(slug)}` : null,
    fetchWithAuth,
    { dedupingInterval: 0, revalidateOnMount: true }
  );

  const {
    data: seatsData,
    isLoading: seatsLoading,
    isValidating: seatsValidating,
    mutate: mutateSeats,
  } = useSWR(
    isOwnerAuthenticated ? `/api/seats?slug=${encodeURIComponent(slug)}` : null,
    fetchWithAuth,
    { dedupingInterval: 0, revalidateOnMount: true }
  );

  useEffect(() => {
    if (statsError && (statsError.status === 401 || statsError.status === 403)) {
      setIsOwnerAuthenticated(false);
    }
  }, [statsError]);

  useEffect(() => {
    if (statsData) setStats(statsData);
  }, [statsData]);

  useEffect(() => {
    if (seatsData) {
      setSeats(Array.isArray(seatsData) ? seatsData : []);
      setLoadingSeats(false);
    } else if (!seatsLoading && isOwnerAuthenticated) {
      setLoadingSeats(false);
    }
  }, [seatsData, seatsLoading, isOwnerAuthenticated]);

  useEffect(() => {
    if (!isOwnerAuthenticated) return;

    fetchLibrarySettingsCached(slug)
      .then((data) => {
        if (data?.settings?.shifts_config) {
          setShiftsConfig(data.settings.shifts_config);
        }
      })
      .catch(() => {});
  }, [isOwnerAuthenticated, slug]);

  if (checkingOwner) {
    return <p className="text-neutral-400 text-center py-10">Verifying dashboard permissions...</p>;
  }

  if (!isOwnerAuthenticated) {
    return (
      <div className="flex items-center justify-center min-h-[50vh] px-4">
        <form 
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              const res = await fetch("/api/auth/login", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  slug,
                  role: "owner",
                  password: ownerPassword.trim(),
                }),
              });
              const data = await res.json();
              if (res.ok) {
                sessionStorage.setItem("target_lib_owner_auth", "true");
                localStorage.setItem("target_lib_owner_auth", "true");
                const current = getStoredSession();
                setStoredSession({
                  ...current,
                  role: "owner",
                  librarySlug: slug,
                  username: data.user?.username || current.username || "owner",
                  fullName: data.user?.fullName || current.fullName || "Library Owner",
                });
                setIsOwnerAuthenticated(true);
              } else {
                setOwnerError(data.error || "Incorrect owner passcode. Access denied.");
              }
            } catch {
              setOwnerError("Authentication error. Please try again.");
            }
          }}
          className="bg-panel-bg border border-panel-border rounded-2xl p-8 w-full max-w-sm shadow-2xl relative overflow-hidden backdrop-blur-md space-y-4"
        >
          <div className="absolute top-0 right-0 w-24 h-24 bg-radial from-rose-500/10 to-transparent pointer-events-none" />
          <div className="text-center">
            <span className="text-2xl">🔒</span>
            <h2 className="text-lg font-bold text-foreground mt-2">Owner Credentials Required</h2>
            <p className="text-xs text-text-muted mt-1">Enter owner password to unlock financial statistics and metrics.</p>
          </div>
          
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="block text-[10px] font-extrabold uppercase tracking-wider text-text-muted">
                Owner Password
              </label>
              <button
                type="button"
                onClick={() => setShowOwnerPassword((prev) => !prev)}
                className="text-[10px] font-bold text-rose-600 dark:text-rose-400 hover:underline flex items-center gap-1 cursor-pointer select-none"
              >
                <span>{showOwnerPassword ? "🙈 Hide" : "👁️ Show"}</span>
              </button>
            </div>
            <div className="relative">
              <input
                type={showOwnerPassword ? "text" : "password"}
                value={ownerPassword}
                onChange={(e) => {
                  setOwnerPassword(e.target.value);
                  setOwnerError("");
                }}
                placeholder="••••••••"
                required
                className="w-full bg-background border border-panel-border rounded-lg pl-3 pr-10 py-2 text-sm text-foreground focus:outline-none focus:border-rose-500 transition-all font-mono"
              />
              <button
                type="button"
                onClick={() => setShowOwnerPassword((prev) => !prev)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-main text-sm transition select-none cursor-pointer"
                title={showOwnerPassword ? "Hide password" : "Show password"}
                aria-label={showOwnerPassword ? "Hide password" : "Show password"}
              >
                {showOwnerPassword ? "🙈" : "👁️"}
              </button>
            </div>
          </div>

          {ownerError && (
            <p className="text-rose-600 dark:text-rose-400 text-xs font-semibold">
              ⚠️ {ownerError}
            </p>
          )}

          <button
            type="submit"
            className="w-full bg-rose-600 hover:bg-rose-500 text-white font-semibold text-xs py-2.5 rounded-lg transition-all active:scale-95 cursor-pointer"
          >
            Unlock Dashboard
          </button>
        </form>
      </div>
    );
  }

  if (statsError && !stats) {
    return (
      <div className="text-center py-10 space-y-3">
        <p className="text-rose-500 text-sm font-semibold">⚠️ {statsError.message || "Failed to load dashboard metrics."}</p>
        <button
          type="button"
          onClick={() => {
            mutateStats();
            mutateSeats();
          }}
          className="px-4 py-2 rounded-xl bg-card-bg border border-panel-border text-xs font-bold hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  if (!stats) return <p className="text-neutral-400 text-center py-10">Loading analytical metrics...</p>;

  const cards = [
    {
      label: "Total Seats",
      value: stats.totalSeats,
      color: "text-foreground",
      bgGlow: "from-neutral-500/5 to-transparent",
      borderColor: "border-card-border",
    },
    {
      label: "Occupied Seats",
      value: stats.occupied,
      color: "text-rose-600 dark:text-rose-400",
      bgGlow: "from-rose-500/10 to-transparent",
      borderColor: "border-rose-500/20",
    },
    {
      label: "Available Seats",
      value: stats.free,
      color: "text-emerald-600 dark:text-emerald-400",
      bgGlow: "from-emerald-500/10 to-transparent",
      borderColor: "border-emerald-500/20",
    },
    {
      label: "Floating (Non-Desk)",
      value: stats.floatingCount ?? 0,
      color: "text-indigo-600 dark:text-indigo-400",
      bgGlow: "from-indigo-500/10 to-transparent",
      borderColor: "border-indigo-500/20",
    },
    {
      label: "Expiring in 7 Days",
      value: stats.expiringSoon,
      color: "text-amber-700 dark:text-amber-400",
      bgGlow: "from-amber-500/10 to-transparent",
      borderColor: "border-amber-500/20",
    },
    {
      label: "Fees Overdue",
      value: stats.dueFeesCount ?? 0,
      color: "text-blue-600 dark:text-blue-400",
      bgGlow: "from-blue-500/15 to-transparent",
      borderColor: "border-blue-500/30",
      link: `/l/${encodeURIComponent(slug)}/due-fees`,
    },
    {
      label: "This Month's Verified Earnings",
      value: `₹${stats.monthRevenue.toLocaleString()}`,
      color: "text-blue-600 dark:text-blue-400",
      bgGlow: "from-blue-500/10 to-transparent",
      borderColor: "border-blue-500/20",
    },
    {
      label: "Monthly Run Rate",
      value: `₹${stats.activeMonthlyRevenue.toLocaleString()}`,
      color: "text-teal-600 dark:text-teal-400",
      bgGlow: "from-teal-500/10 to-transparent",
      borderColor: "border-teal-500/20",
    },
    {
      label: "Total Verified Collections",
      value: `₹${stats.lifetimeRevenue.toLocaleString()}`,
      color: "text-purple-600 dark:text-purple-400",
      bgGlow: "from-purple-500/10 to-transparent",
      borderColor: "border-purple-500/20",
      link: `/l/${encodeURIComponent(slug)}/collections`,
    },
    ...((stats.pendingVerificationCount ?? 0) > 0
      ? [
          {
            label: `⏳ Pending Verification (${stats.pendingVerificationCount})`,
            value: `₹${(stats.pendingVerificationRevenue ?? 0).toLocaleString()}`,
            color: "text-amber-600 dark:text-amber-400",
            bgGlow: "from-amber-500/10 to-transparent",
            borderColor: "border-amber-500/25",
            link: `/l/${encodeURIComponent(slug)}/collections`,
          },
        ]
      : []),
  ];

  // Group seats by occupancy type strictly matching color definitions:
  // - GREEN: Free seats (0 occupants)
  // - RED: Full Day (1 person allocating the shift for all day and for a fixed duration of time)
  // - ORANGE: Partially filled (1+ shifts occupied, yet another shift can still be accommodated)
  // - PURPLE: Completely occupied by multiple shifts and more shifts cannot be added
  const freeSeatsList = seats.filter((s) => !s.occupied);
  
  const fullSeatsList = seats.filter(
    (s) =>
      s.occupied &&
      (s.status === "full_day" || s.receipts?.some((r: any) => r.subscription_type === "full_day"))
  );

  const doubleShiftSeatsList = seats.filter(
    (s) =>
      s.occupied &&
      !fullSeatsList.includes(s) &&
      (s.is_double_shift || s.status === "double_shift" || s.can_accommodate_another === false)
  );

  const partialSeatsList = seats.filter(
    (s) =>
      s.occupied &&
      !fullSeatsList.includes(s) &&
      !doubleShiftSeatsList.includes(s)
  );

  // SVG Area Chart Calculations (Rolling 6-month trends)
  const trend = stats.revenueTrend || [];
  const maxRevenue = Math.max(...trend.map((t) => t.revenue), 1000);
  const chartHeight = 160;
  const chartWidth = 460;
  
  const points = trend.map((t, idx) => {
    const x = trend.length > 1 ? (idx / (trend.length - 1)) * (chartWidth - 80) + 50 : 50;
    const y = chartHeight - (t.revenue / maxRevenue) * 110 - 20;
    return { x, y, label: t.month, value: t.revenue };
  });

  const pathD = points.length > 0 ? `M ${points.map((p) => `${p.x},${p.y}`).join(" L ")}` : "";
  const fillD = points.length > 0 ? `${pathD} L ${points[points.length - 1].x},${chartHeight - 10} L ${points[0].x},${chartHeight - 10} Z` : "";

  // Shift counts progress items
  const SHIFT_PALETTES = [
    { color: "bg-rose-500", text: "text-rose-600 dark:text-rose-400" },
    { color: "bg-emerald-500", text: "text-emerald-600 dark:text-emerald-400" },
    { color: "bg-amber-500", text: "text-amber-600 dark:text-amber-400" },
    { color: "bg-blue-500", text: "text-blue-600 dark:text-blue-400" },
    { color: "bg-purple-500", text: "text-purple-600 dark:text-purple-400" },
    { color: "bg-teal-500", text: "text-teal-600 dark:text-teal-400" },
    { color: "bg-sky-500", text: "text-sky-600 dark:text-sky-400" },
  ];

  const shiftList =
    stats.shiftBreakdown && stats.shiftBreakdown.length > 0
      ? stats.shiftBreakdown.map((s, idx) => ({
          name: s.name,
          count: s.count,
          color: SHIFT_PALETTES[idx % SHIFT_PALETTES.length].color,
          text: SHIFT_PALETTES[idx % SHIFT_PALETTES.length].text,
        }))
      : [
          { name: "Full Day Pass", count: stats.shiftCounts?.full_day || 0, color: "bg-rose-500", text: "text-rose-600 dark:text-rose-400" },
          { name: "Shift 1", count: stats.shiftCounts?.shift_1 || 0, color: "bg-emerald-500", text: "text-emerald-600 dark:text-emerald-400" },
          { name: "Shift 2", count: stats.shiftCounts?.shift_2 || 0, color: "bg-amber-500", text: "text-amber-600 dark:text-amber-400" },
          { name: "Shift 3", count: stats.shiftCounts?.shift_3 || 0, color: "bg-blue-500", text: "text-blue-600 dark:text-blue-400" },
        ];
  const maxShiftCount = Math.max(...shiftList.map((s) => s.count), 1);

  // Hourly load Timeline variables
  const occupancyList = stats.hourlyOccupancy || [];
  const maxOccupancyCount = stats.totalSeats || 50;

  return (
    <div className="w-full min-w-0 sm:max-w-[96vw] 2xl:max-w-[1750px] mx-auto px-3 sm:px-6 md:px-8 py-6 space-y-8">
      {/* Metrics Section */}
      <div className="space-y-6">
        <div className="bg-panel-bg border border-panel-border rounded-2xl p-6 backdrop-blur-md flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500 shadow-[0_0_10px_rgba(244,63,94,0.5)]" />
              Executive Dashboard
            </h1>
            <p className="text-xs text-text-muted mt-1">Real-time status metrics and financial performance for this library.</p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => {
                mutateStats();
                mutateSeats();
              }}
              disabled={statsValidating || seatsValidating}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-card-bg border border-panel-border hover:bg-neutral-100 dark:hover:bg-neutral-800 text-xs font-bold transition shadow-xs text-text-main cursor-pointer disabled:opacity-60"
              title="Refresh live dashboard metrics"
            >
              <span className={statsValidating || seatsValidating ? "animate-spin" : ""}>↻</span>
              {statsValidating || seatsValidating ? "Refreshing..." : "Refresh"}
            </button>
            <Link
              href={`/l/${encodeURIComponent(slug)}/due-fees`}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-blue-500/10 border border-blue-500/30 hover:bg-blue-500/20 text-xs font-bold transition shadow-xs text-blue-600 dark:text-blue-400 cursor-pointer"
            >
              <span className="w-2 h-2 rounded-full bg-blue-500 animate-pulse" />
              Due Fees ({stats?.dueFeesCount ?? 0})
            </Link>
            <Link
              href={`/l/${encodeURIComponent(slug)}/collections`}
              className="self-start md:self-auto inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-card-bg border border-panel-border hover:bg-neutral-100 dark:hover:bg-neutral-800 text-xs font-bold transition shadow-xs text-text-main cursor-pointer"
            >
              💰 View Daily Fees Register
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-4 xl:grid-cols-8 gap-3">
          {cards.map((c) => {
            const cardContent = (
              <div
                key={c.label}
                className={`relative overflow-hidden bg-card-bg border ${c.borderColor} rounded-2xl p-4 transition-all duration-200 hover:-translate-y-0.5 shadow-md shadow-black/5 group h-full flex flex-col justify-between ${
                  c.link ? "cursor-pointer hover:border-blue-500/50" : ""
                }`}
              >
                <div className={`absolute top-0 right-0 w-24 h-24 bg-gradient-to-bl ${c.bgGlow} pointer-events-none rounded-bl-full`} />
                <p className="text-[10px] uppercase font-bold tracking-wider text-text-muted">{c.label}</p>
                <div className="flex items-baseline justify-between mt-2">
                  <p className={`text-xl md:text-2xl font-black ${c.color} tracking-tight`}>{c.value}</p>
                  {c.link && (
                    <span className="text-xs text-blue-500 group-hover:translate-x-0.5 transition-transform">
                      &rarr;
                    </span>
                  )}
                </div>
              </div>
            );

            return c.link ? (
              <Link key={c.label} href={c.link} className="block">
                {cardContent}
              </Link>
            ) : (
              <div key={c.label}>{cardContent}</div>
            );
          })}
        </div>
      </div>

      {/* Analytics & Graphs Section */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* 6-Month Revenue Trend Area Chart */}
        <div className="lg:col-span-2 bg-panel-bg border border-panel-border rounded-2xl p-6 backdrop-blur-md relative overflow-hidden flex flex-col justify-between">
          <div>
            <div className="flex justify-between items-center mb-4">
              <div>
                <h3 className="text-sm font-bold uppercase tracking-wider text-foreground flex items-center gap-2">
                  <span>📈</span> Rolling Collections Trend
                </h3>
                <p className="text-xs text-text-muted mt-0.5">Historical monthly fee receipts over last 6 cycles</p>
              </div>
              <span className="text-xs font-mono font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2.5 py-1 rounded-full border border-emerald-500/20">
                Peak: ₹{maxRevenue.toLocaleString()}
              </span>
            </div>

            {/* SVG Interactive Trend Visual */}
            <div className="relative w-full h-[180px] mt-2">
              {trend.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs text-text-muted">
                  No historical trend logged yet
                </div>
              ) : (
                <svg className="w-full h-full overflow-visible" viewBox={`0 0 ${chartWidth} ${chartHeight}`}>
                  <defs>
                    <linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#f43f5e" stopOpacity="0.35" />
                      <stop offset="100%" stopColor="#f43f5e" stopOpacity="0.0" />
                    </linearGradient>
                  </defs>

                  {/* Horizontal Guideline */}
                  <line x1="40" y1="20" x2={chartWidth - 20} y2="20" stroke="currentColor" strokeOpacity="0.08" strokeDasharray="3 3" />
                  <line x1="40" y1={chartHeight - 40} x2={chartWidth - 20} y2={chartHeight - 40} stroke="currentColor" strokeOpacity="0.08" strokeDasharray="3 3" />

                  {/* Shaded Area */}
                  <path d={fillD} fill="url(#areaGrad)" />
                  
                  {/* Line Stroke */}
                  <path d={pathD} fill="none" stroke="#f43f5e" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />

                  {/* Interactive Points */}
                  {points.map((p, i) => (
                    <g key={i} className="cursor-pointer group">
                      <circle
                        cx={p.x}
                        cy={p.y}
                        r="5"
                        className="fill-card-bg stroke-rose-500 stroke-[3px] group-hover:r-[7px] transition-all"
                        onMouseEnter={() => setHoveredPoint(p)}
                        onMouseLeave={() => setHoveredPoint(null)}
                      />
                      <text
                        x={p.x}
                        y={chartHeight - 8}
                        textAnchor="middle"
                        className="text-[9px] fill-text-muted font-mono font-medium"
                      >
                        {p.label}
                      </text>
                    </g>
                  ))}
                </svg>
              )}

              {/* Tooltip Overlay */}
              {hoveredPoint && (
                <div 
                  className="absolute pointer-events-none bg-neutral-900/90 text-white text-[11px] font-mono px-3 py-1.5 rounded-lg shadow-xl border border-neutral-700 -translate-x-1/2 -translate-y-full mb-2"
                  style={{ left: `${(hoveredPoint.x / chartWidth) * 100}%`, top: `${(hoveredPoint.y / chartHeight) * 100}%` }}
                >
                  <p className="font-bold text-rose-400">{hoveredPoint.label}</p>
                  <p>₹{hoveredPoint.value.toLocaleString()}</p>
                </div>
              )}
            </div>
          </div>

          <div className="border-t border-panel-border pt-4 mt-2 flex justify-between items-center text-[11px] text-text-muted">
            <span>Average: ₹{Math.round(trend.reduce((a, b) => a + b.revenue, 0) / (trend.length || 1)).toLocaleString()} / mo</span>
            <span>Recorded up to {new Date().toLocaleDateString("en-IN", { month: "short", year: "numeric" })}</span>
          </div>
        </div>

        {/* Shift Breakdown Progress Metrics */}
        <div className="bg-panel-bg border border-panel-border rounded-2xl p-6 backdrop-blur-md flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-bold uppercase tracking-wider text-foreground flex items-center gap-2 mb-1">
              <span>⏰</span> Enrollment by Slot
            </h3>
            <p className="text-xs text-text-muted mb-4">Member distribution across study periods</p>

            <div className="space-y-4">
              {shiftList.map((s) => {
                const pct = Math.round((s.count / (stats.occupied || 1)) * 100);
                return (
                  <div key={s.name} className="space-y-1.5">
                    <div className="flex justify-between items-center text-xs">
                      <span className="font-medium text-foreground">{s.name}</span>
                      <span className="font-mono font-bold text-text-muted">
                        {s.count} <span className="text-[10px] text-text-muted font-normal">({pct}%)</span>
                      </span>
                    </div>
                    <div className="w-full bg-neutral-500/10 rounded-full h-2 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${s.color} transition-all duration-500`}
                        style={{ width: `${(s.count / maxShiftCount) * 100}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="bg-card-bg border border-panel-border rounded-xl p-3 mt-4 text-center">
            <p className="text-[11px] text-text-muted">
              Most Popular: <strong className="text-foreground">{shiftList.reduce((prev, curr) => (curr.count > prev.count ? curr : prev)).name}</strong>
            </p>
          </div>
        </div>
      </div>

      {/* Hourly Occupancy Heat Timeline */}
      <div className="bg-panel-bg border border-panel-border rounded-2xl p-6 backdrop-blur-md space-y-3">
        <div className="flex justify-between items-center flex-wrap gap-2">
          <div>
            <h3 className="text-sm font-bold uppercase tracking-wider text-foreground flex items-center gap-2">
              <span>🕒</span> Hourly Occupancy & Traffic Heatmap
            </h3>
            <p className="text-xs text-text-muted mt-0.5">Estimated student density in the study hall throughout open hours</p>
          </div>
          <span className="text-xs font-mono text-text-muted">Capacity: {stats.totalSeats} seats</span>
        </div>

        <div className="grid grid-cols-4 md:grid-cols-8 gap-2 pt-3">
          {occupancyList.map((o) => {
            const pct = Math.min(100, Math.round((o.count / maxOccupancyCount) * 100));
            const isHigh = pct >= 65;
            const isMed = pct >= 35 && pct < 65;

            return (
              <div 
                key={o.period} 
                className={`border rounded-xl p-3 text-center transition-all ${
                  isHigh 
                    ? "bg-rose-500/10 border-rose-500/30 text-rose-600 dark:text-rose-400" 
                    : isMed 
                    ? "bg-amber-500/10 border-amber-500/20 text-amber-700 dark:text-amber-400" 
                    : "bg-card-bg border-panel-border text-text-muted"
                }`}
              >
                <p className="text-[10px] font-bold uppercase tracking-wider font-mono">{o.period}</p>
                <p className="text-lg font-black mt-1 font-mono">{o.count}</p>
                <div className="w-full bg-neutral-500/10 rounded-full h-1 mt-2 overflow-hidden">
                  <div 
                    className={`h-full rounded-full ${isHigh ? "bg-rose-500" : isMed ? "bg-amber-500" : "bg-emerald-500"}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <p className="text-[9px] mt-1 font-mono font-medium">{pct}% Full</p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Seat Management Roster Explorer */}
      <div className="bg-panel-bg border border-panel-border rounded-2xl p-6 backdrop-blur-md space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-panel-border pb-4">
          <div>
            <h3 className="text-sm font-bold uppercase tracking-wider text-foreground flex items-center gap-2">
              <span>🪑</span> Desk Space Occupancy Roster
            </h3>
            <p className="text-xs text-text-muted mt-0.5">Quick seat breakdown by booking status and shift allocations</p>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0">
            <button
              onClick={() => setActiveTab("free")}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                activeTab === "free"
                  ? "bg-emerald-600 text-white shadow-xs"
                  : "bg-card-bg border border-panel-border text-text-muted hover:text-foreground"
              }`}
            >
              🟢 Free ({freeSeatsList.length})
            </button>
            <button
              onClick={() => setActiveTab("full")}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                activeTab === "full"
                  ? "bg-rose-600 text-white shadow-xs"
                  : "bg-card-bg border border-panel-border text-text-muted hover:text-foreground"
              }`}
            >
              🔴 Full Day ({fullSeatsList.length})
            </button>
            <button
              onClick={() => setActiveTab("partial")}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                activeTab === "partial"
                  ? "bg-orange-600 text-white shadow-xs"
                  : "bg-card-bg border border-panel-border text-text-muted hover:text-foreground"
              }`}
            >
              🟠 Partially Filled ({partialSeatsList.length})
            </button>
            <button
              onClick={() => setActiveTab("double")}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                activeTab === "double"
                  ? "bg-purple-600 text-white shadow-xs"
                  : "bg-card-bg border border-panel-border text-text-muted hover:text-foreground"
              }`}
            >
              🟣 Multiple Shifts (Full) ({doubleShiftSeatsList.length})
            </button>
          </div>
        </div>

        {loadingSeats ? (
          <p className="text-center py-8 text-xs text-text-muted">Loading seat grid...</p>
        ) : (
          <div className="pt-2">
            {activeTab === "free" && (
              <div className="space-y-4">
                <p className="text-[10px] uppercase font-bold tracking-wider text-text-muted">Unoccupied Seats (Available for all shifts)</p>
                <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-10 gap-2.5 max-h-[350px] overflow-y-auto p-1">
                  {freeSeatsList.map((s) => (
                    <Link
                      key={s.seat_id}
                      href={`/l/${encodeURIComponent(slug)}/new-receipt?seat_number=${s.seat_number}`}
                      className="bg-emerald-100 text-emerald-950 border-2 border-emerald-400 hover:bg-emerald-200 hover:border-emerald-500 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border dark:border-emerald-500/20 dark:hover:bg-emerald-500/20 dark:hover:border-emerald-500/40 px-3 py-2.5 rounded-xl font-black text-center text-xs transition-all hover:-translate-y-0.5 shadow-2xs flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <span className="text-[10px]">🪑</span> Seat {s.seat_number}
                    </Link>
                  ))}
                  {freeSeatsList.length === 0 && (
                    <p className="text-xs text-text-muted py-4 col-span-full">No available seats left!</p>
                  )}
                </div>
              </div>
            )}

            {activeTab === "partial" && (
              <div className="space-y-4">
                <p className="text-[10px] uppercase font-bold tracking-wider text-orange-600 dark:text-orange-400">
                  🟠 Partially Filled Seats (Another shift can be filled)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5 max-h-[350px] overflow-y-auto p-1">
                  {partialSeatsList.map((s) => {
                    const r = s.receipts[0];
                    return (
                      <Link
                        key={s.seat_id}
                        href={`/l/${encodeURIComponent(slug)}/members/${r.student_id}`}
                        className="bg-orange-50/50 hover:bg-orange-100/60 dark:bg-card-bg dark:hover:bg-neutral-800/60 border border-orange-300 dark:border-panel-border p-4 rounded-2xl flex justify-between items-center transition-all hover:-translate-y-0.5 shadow-2xs group cursor-pointer"
                      >
                        <div className="space-y-1">
                          <p className="text-xs text-text-muted">Seat number</p>
                          <p className="text-base font-extrabold text-foreground flex items-center gap-1.5">
                            <span className="text-sm">🪑</span> {s.seat_number}
                          </p>
                          <p className="text-[11px] text-text-details font-medium mt-1">
                            Occupant: <span className="font-semibold text-foreground group-hover:text-orange-600 dark:group-hover:text-orange-400 transition-colors">{r.member?.name}</span>
                          </p>
                        </div>
                        <span className="text-[9px] font-black uppercase bg-orange-100 text-orange-950 dark:bg-orange-500/15 dark:text-orange-400 border border-orange-400 dark:border-orange-500/25 px-2.5 py-1 rounded-full tracking-wider">
                          {getShiftDisplayLabel(r.shift_type, r.subscription_type, shiftsConfig)}
                        </span>
                      </Link>
                    );
                  })}
                  {partialSeatsList.length === 0 && (
                    <p className="text-xs text-text-muted py-4 col-span-full">No partially filled seats currently booked.</p>
                  )}
                </div>
              </div>
            )}

            {activeTab === "double" && (
              <div className="space-y-4">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <p className="text-[10px] uppercase font-extrabold tracking-wider text-purple-600 dark:text-purple-400">
                    🟣 Multiple Shifts Occupied (Completely Full — No More Shifts Can Be Added)
                  </p>
                  <span className="text-xs text-text-muted">
                    Total: <strong className="text-foreground">{doubleShiftSeatsList.length}</strong> seats
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5 max-h-[350px] overflow-y-auto p-1">
                  {doubleShiftSeatsList.map((s) => (
                    <div
                      key={s.seat_id}
                      className="bg-purple-50/50 hover:bg-purple-100/60 dark:bg-card-bg dark:hover:bg-neutral-800/60 border border-purple-300 dark:border-panel-border p-4 rounded-2xl flex flex-col justify-between gap-3 shadow-2xs transition"
                    >
                      <div className="flex justify-between items-center">
                        <p className="text-base font-extrabold text-foreground flex items-center gap-1.5">
                          <span className="text-sm">🪑</span> Seat {s.seat_number}
                        </p>
                        <span className="text-[9px] font-black uppercase bg-purple-100 text-purple-950 dark:bg-purple-500/15 dark:text-purple-300 border border-purple-400 dark:border-purple-500/25 px-2.5 py-1 rounded-full tracking-wider flex items-center gap-1">
                          <span>🟣</span> Multiple Shifts (Full)
                        </span>
                      </div>
                      <div className="space-y-2">
                        {s.receipts.map((r: any) => (
                          <Link
                            key={r.receipt_no}
                            href={`/l/${encodeURIComponent(slug)}/members/${r.student_id}`}
                            className="block text-xs p-3 rounded-xl bg-card-bg hover:bg-purple-100/40 dark:bg-background/60 dark:hover:bg-purple-500/10 border border-panel-border hover:border-purple-400 dark:hover:border-purple-500/25 transition group cursor-pointer shadow-2xs"
                          >
                            <div className="flex justify-between items-center">
                              <span className="font-bold text-foreground group-hover:text-purple-700 dark:group-hover:text-purple-400 transition-colors">
                                {r.member?.name}
                              </span>
                              <span className="text-[10px] text-text-muted font-mono">
                                #{r.student_id}
                              </span>
                            </div>
                            <div className="flex justify-between items-center mt-1.5 text-[10px]">
                              <span className="text-purple-700 dark:text-purple-400 font-bold uppercase">
                                {getShiftDisplayLabel(r.shift_type, r.subscription_type, shiftsConfig)}
                              </span>
                              <span className="text-text-muted">
                                Exp: {r.end_date}
                              </span>
                            </div>
                          </Link>
                        ))}
                      </div>
                    </div>
                  ))}
                  {doubleShiftSeatsList.length === 0 && (
                    <p className="text-xs text-text-muted py-4 col-span-full">No double shifted seats currently booked.</p>
                  )}
                </div>
              </div>
            )}

            {activeTab === "full" && (
              <div className="space-y-4">
                <p className="text-[10px] uppercase font-extrabold tracking-wider text-text-muted">Full-Day Seats (1 Student Dedicated Full Day)</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5 max-h-[350px] overflow-y-auto p-1">
                  {fullSeatsList.map((s) => (
                    <div
                      key={s.seat_id}
                      className="bg-rose-50/50 hover:bg-rose-100/60 dark:bg-card-bg dark:hover:bg-neutral-800/60 border border-rose-300 dark:border-panel-border p-4 rounded-2xl flex flex-col justify-between gap-3.5 shadow-2xs"
                    >
                      <div className="flex justify-between items-center">
                        <p className="text-base font-extrabold text-foreground flex items-center gap-1.5">
                          <span className="text-sm">🪑</span> Seat {s.seat_number}
                        </p>
                        <span className="text-[9px] font-black uppercase bg-rose-100 text-rose-950 dark:bg-rose-500/15 dark:text-rose-400 border border-rose-400 dark:border-rose-500/25 px-2.5 py-1 rounded-full tracking-wider">
                          Full Day
                        </span>
                      </div>
                      <div className="space-y-2">
                        {s.receipts.map((r: any) => (
                          <Link
                            key={r.receipt_no}
                            href={`/l/${encodeURIComponent(slug)}/members/${r.student_id}`}
                            className="block text-xs p-3 rounded-xl bg-card-bg hover:bg-rose-100/40 dark:bg-background/60 dark:hover:bg-rose-500/10 border border-panel-border hover:border-rose-400 dark:hover:border-rose-500/25 transition group cursor-pointer shadow-2xs"
                          >
                            <div className="flex justify-between">
                              <span className="font-bold text-foreground group-hover:text-rose-500 dark:group-hover:text-rose-400 transition-colors">
                                {r.member?.name}
                              </span>
                              <span className="text-[10px] text-text-muted font-mono">
                                ID: #{r.student_id}
                              </span>
                            </div>
                            <p className="text-[10px] text-text-muted mt-1">
                              Valid until: <strong className="text-foreground">{r.end_date}</strong>
                            </p>
                          </Link>
                        ))}
                      </div>
                    </div>
                  ))}
                  {fullSeatsList.length === 0 && (
                    <p className="text-xs text-text-muted py-4 col-span-full">No full-day seats currently booked.</p>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default function DashboardView({ tenantSlug }: { tenantSlug?: string }) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center p-4">
          <div className="w-8 h-8 border-3 border-rose-500 border-t-transparent rounded-full animate-spin"></div>
        </div>
      }
    >
      <DashboardInner tenantSlug={tenantSlug} />
    </Suspense>
  );
}
