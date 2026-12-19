"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { triggerPWAInstall } from "@/lib/PWAInstallPrompt";
import ThemeToggle from "@/lib/ThemeToggle";
import { SUPPORT_EMAIL, whatsappLink } from "@/lib/site";
import LibraryDirectorySection from "@/components/LibraryDirectorySection";
import { ProductShowcaseSection, SavingsCalculatorSection, FaqSection } from "@/components/LandingShowcase";

// Mini 24-seat interactive demo data for prospective library owners to test
interface DemoSeat {
  id: number;
  status: "free" | "full_day" | "half_day" | "double_shift" | "due";
  studentName?: string;
  shift?: string;
}

const INITIAL_DEMO_SEATS: DemoSeat[] = [
  { id: 1, status: "full_day", studentName: "Rahul S.", shift: "Full Day" },
  { id: 2, status: "double_shift", studentName: "Amit (M) & Priya (E)", shift: "2x Shift" },
  { id: 3, status: "free" },
  { id: 4, status: "half_day", studentName: "Sushil D.", shift: "Shift 1" },
  { id: 5, status: "due", studentName: "Neeraj R.", shift: "Overdue 2 Days" },
  { id: 6, status: "free" },
  { id: 7, status: "full_day", studentName: "Mansi M.", shift: "Full Day" },
  { id: 8, status: "double_shift", studentName: "Vikas & Ankit", shift: "2x Shift" },
  { id: 9, status: "free" },
  { id: 10, status: "free" },
  { id: 11, status: "half_day", studentName: "Rohan K.", shift: "Shift 2" },
  { id: 12, status: "full_day", studentName: "Kavita N.", shift: "Full Day" },
  { id: 13, status: "due", studentName: "Deepak S.", shift: "Overdue 4 Days" },
  { id: 14, status: "free" },
  { id: 15, status: "double_shift", studentName: "Mohit & Aarti", shift: "2x Shift" },
  { id: 16, status: "free" },
  { id: 17, status: "full_day", studentName: "Alok T.", shift: "Full Day" },
  { id: 18, status: "free" },
  { id: 19, status: "half_day", studentName: "Sonia G.", shift: "Shift 1" },
  { id: 20, status: "free" },
  { id: 21, status: "full_day", studentName: "Harish B.", shift: "Full Day" },
  { id: 22, status: "double_shift", studentName: "Pooja & Ritu", shift: "2x Shift" },
  { id: 23, status: "free" },
  { id: 24, status: "free" },
];

type SeatFilter = "all" | DemoSeat["status"];

export default function SaaSMarketingLandingPage() {
  const [demoSeats, setDemoSeats] = useState<DemoSeat[]>(INITIAL_DEMO_SEATS);
  const [selectedSeat, setSelectedSeat] = useState<DemoSeat | null>(INITIAL_DEMO_SEATS[1]);
  const [seatFilter, setSeatFilter] = useState<SeatFilter>("all");
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [isAppStarting, setIsAppStarting] = useState<boolean>(true);

  const demoWaUrl = whatsappLink("Hi! I saw LibraryOS and would like a quick 5-minute demo for my study library.");

  useEffect(() => {
    const t = setTimeout(() => setIsAppStarting(false), 700);
    return () => clearTimeout(t);
  }, []);

  const handleSeatClick = (seat: DemoSeat) => {
    setSelectedSeat(seat);
  };

  const simulateBookSeat = (seatId: number) => {
    setDemoSeats((prev) =>
      prev.map((s) =>
        s.id === seatId
          ? { ...s, status: "full_day", studentName: "New Student (Demo)", shift: "Full Day • ₹900 Paid" }
          : s
      )
    );
    setSelectedSeat({
      id: seatId,
      status: "full_day",
      studentName: "New Student (Demo)",
      shift: "Full Day • ₹900 Paid",
    });
  };

  const simulateClearDue = (seatId: number) => {
    setDemoSeats((prev) =>
      prev.map((s) =>
        s.id === seatId
          ? { ...s, status: "full_day", shift: "Renewed • 30 Days Active" }
          : s
      )
    );
    if (selectedSeat?.id === seatId) {
      setSelectedSeat({ ...selectedSeat, status: "full_day", shift: "Renewed • 30 Days Active" });
    }
  };

  const resetSimulator = () => {
    setDemoSeats(INITIAL_DEMO_SEATS);
    setSeatFilter("all");
    setSelectedSeat(INITIAL_DEMO_SEATS[1]);
  };

  const filteredDemoSeats = seatFilter === "all"
    ? demoSeats
    : demoSeats.filter((s) => s.status === seatFilter);

  return (
    <div className="min-h-screen bg-background text-foreground selection:bg-rose-500 selection:text-white">
      {/* 1. Global SaaS Navbar */}
      <header className="sticky top-0 z-50 bg-background/85 backdrop-blur-lg border-b border-panel-border px-4 md:px-8 py-3.5 transition-all">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
          <Link href="/" className="flex items-center gap-2.5 group shrink-0">
            <img
              src="/libraryos-logo.png"
              alt="LibraryOS"
              className="w-10 h-10 rounded-xl object-contain bg-white p-0.5 border border-panel-border shadow-xs group-hover:scale-105 transition-transform"
            />
            <div>
              <span className="font-extrabold text-base tracking-widest text-transparent bg-clip-text bg-gradient-to-r from-rose-600 to-amber-500">
                LIBRARYOS
              </span>
              <span className="text-[10px] text-text-muted block -mt-1 font-mono">B2B SaaS</span>
            </div>
          </Link>

          {/* Center Nav Links (Desktop) */}
          <nav className="hidden lg:flex items-center gap-5 text-xs font-semibold text-text-muted">
            <a href="#directory" className="hover:text-text-main transition">Find Libraries</a>
            <a href="#interactive-demo" className="hover:text-text-main transition">Seat Simulator</a>
            <a href="#showcase" className="hover:text-text-main transition">Product Tour</a>
            <a href="#features" className="hover:text-text-main transition">Features</a>
            <Link href="/l/demo-library" className="hover:text-text-main text-rose-600 dark:text-rose-400 font-bold transition flex items-center gap-1">
              <span>✨</span> Live Demo
            </Link>
            <a href="#pricing" className="hover:text-text-main transition">Pricing</a>
            <a href="#faq" className="hover:text-text-main transition">FAQ</a>
            <button
              onClick={triggerPWAInstall}
              className="px-2.5 py-1 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/25 font-bold transition flex items-center gap-1 cursor-pointer shadow-2xs"
              title="Install LibraryOS PWA App"
            >
              <span>📲</span> App
            </button>
          </nav>

          {/* Action CTAs + Theme Toggle */}
          <div className="flex items-center gap-2 shrink-0">
            <ThemeToggle />
            <Link
              href="/login"
              className="hidden sm:inline-flex px-3 py-2 rounded-xl text-xs font-bold text-text-muted hover:text-text-main hover:bg-neutral-500/5 transition whitespace-nowrap"
            >
              Sign In
            </Link>
            <Link
              href="/signup"
              className="px-3.5 sm:px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold shadow-sm shadow-rose-600/20 transition active:scale-95 whitespace-nowrap"
            >
              <span className="sm:hidden">Free Trial →</span>
              <span className="hidden sm:inline">Start Free Trial →</span>
            </Link>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="lg:hidden w-9 h-9 rounded-xl border border-panel-border bg-card-bg flex items-center justify-center text-text-main cursor-pointer"
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? "✕" : "☰"}
            </button>
          </div>
        </div>

        {/* Mobile Dropdown Menu */}
        {mobileMenuOpen && (
          <div className="lg:hidden mt-3 pt-3 border-t border-panel-border grid grid-cols-2 gap-2 text-xs font-bold pb-1">
            <a href="#interactive-demo" onClick={() => setMobileMenuOpen(false)} className="px-3 py-2 rounded-xl bg-card-bg border border-panel-border text-text-main">Seat Simulator</a>
            <a href="#showcase" onClick={() => setMobileMenuOpen(false)} className="px-3 py-2 rounded-xl bg-card-bg border border-panel-border text-text-main">Product Tour</a>
            <a href="#features" onClick={() => setMobileMenuOpen(false)} className="px-3 py-2 rounded-xl bg-card-bg border border-panel-border text-text-main">Features</a>
            <a href="#directory" onClick={() => setMobileMenuOpen(false)} className="px-3 py-2 rounded-xl bg-card-bg border border-panel-border text-text-main">Find Libraries</a>
            <a href="#pricing" onClick={() => setMobileMenuOpen(false)} className="px-3 py-2 rounded-xl bg-card-bg border border-panel-border text-text-main">Pricing</a>
            <a href="#faq" onClick={() => setMobileMenuOpen(false)} className="px-3 py-2 rounded-xl bg-card-bg border border-panel-border text-text-main">FAQ</a>
            <Link href="/l/demo-library" onClick={() => setMobileMenuOpen(false)} className="px-3 py-2 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-600 dark:text-rose-400">✨ Live Demo</Link>
            <Link href="/login" onClick={() => setMobileMenuOpen(false)} className="px-3 py-2 rounded-xl bg-card-bg border border-panel-border text-text-main">Client Sign In</Link>
          </div>
        )}
      </header>

      {/* 2. Hero Section with Full-Bleed Architectural Background */}
      <section className="relative overflow-hidden bg-slate-950 text-white">
        <img
          src="/images/hero-modern-hall.jpg"
          alt="Modern study library interior"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-b from-slate-950/90 via-slate-950/75 to-slate-950/95"
        />

        <div className="relative z-10 pt-16 pb-20 sm:pt-20 sm:pb-24 px-4 md:px-8 max-w-7xl mx-auto text-center space-y-7">
          {/* Official Brand + Micro badge */}
          <div className="flex flex-col items-center gap-3">
            <div className="inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full bg-white/10 backdrop-blur-md border border-white/20 text-amber-200 text-xs font-extrabold shadow-sm">
              <img
                src="/libraryos-logo.png"
                alt="LibraryOS Official Logo"
                className="w-5 h-5 rounded-md object-contain bg-white p-0.5"
              />
              <span>Modern Study Library Operating System for India</span>
            </div>
          </div>

          {/* Big Headline */}
          <h1 className="text-3xl sm:text-5xl md:text-6xl font-black tracking-tight max-w-4xl mx-auto leading-[1.12] text-white">
            Ditch the Paper Registers.{" "}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-rose-400 via-amber-300 to-rose-400">
              Run Your Study Library
            </span>{" "}
            on Auto-Pilot.
          </h1>

          {/* Subtitle */}
          <p className="text-sm md:text-base text-slate-200 max-w-2xl mx-auto leading-relaxed">
            The all-in-one platform built for Indian self-study rooms. Prevent double-shift seat clashes, collect fees instantly with <strong className="text-white">0% UPI Soundbox billing</strong>, launch your own library website, and issue digital passes via WhatsApp.
          </p>

          {/* Primary Hero CTAs */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3.5 pt-2">
            <Link
              href="/signup"
              className="w-full sm:w-auto px-7 py-3.5 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white font-extrabold text-sm shadow-lg shadow-rose-600/30 transition-all active:scale-95 text-center"
            >
              Launch Your Library (21-Day Free Trial) 🚀
            </Link>

            <Link
              href="/l/demo-library"
              className="w-full sm:w-auto px-6 py-3.5 rounded-2xl border border-white/25 bg-white/10 hover:bg-white/20 backdrop-blur-md text-white text-xs font-bold transition text-center flex items-center justify-center gap-2"
            >
              <span>👀</span> Explore Live Demo Desk ↗
            </Link>

            {demoWaUrl ? (
              <a
                href={demoWaUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full sm:w-auto px-5 py-3.5 rounded-2xl border border-emerald-400/35 bg-emerald-500/15 hover:bg-emerald-500/25 backdrop-blur-md text-emerald-200 text-xs font-bold transition text-center"
              >
                💬 WhatsApp for Demo
              </a>
            ) : (
              <Link
                href="/contact"
                className="w-full sm:w-auto px-5 py-3.5 rounded-2xl border border-white/20 bg-white/5 hover:bg-white/15 backdrop-blur-md text-slate-200 text-xs font-bold transition text-center"
              >
                💬 Book a 5-Min Demo
              </Link>
            )}
          </div>

          {/* Trust metrics */}
          <div className="pt-6 border-t border-white/15 max-w-3xl mx-auto flex items-center justify-center gap-6 sm:gap-12 flex-wrap text-slate-300 text-xs">
            <div>
              <span className="font-extrabold text-white text-sm">50 to 500+</span>
              <span className="block text-[11px] text-slate-300">Seats Capacity</span>
            </div>
            <div className="w-1 h-1 rounded-full bg-white/30"></div>
            <div>
              <span className="font-extrabold text-emerald-300 text-sm">0% Gateway Fee</span>
              <span className="block text-[11px] text-slate-300">Direct Soundbox UPI</span>
            </div>
            <div className="w-1 h-1 rounded-full bg-white/30"></div>
            <div>
              <span className="font-extrabold text-amber-300 text-sm">Tenant-Isolated</span>
              <span className="block text-[11px] text-slate-300">Private Library Locker</span>
            </div>
            <div className="w-1 h-1 rounded-full bg-white/30"></div>
            <div>
              <span className="font-extrabold text-white text-sm">Instant</span>
              <span className="block text-[11px] text-slate-300">WhatsApp Passes</span>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Interactive Live Seat Matrix Simulator */}
      <section id="interactive-demo" className="py-16 px-4 md:px-8 max-w-6xl mx-auto">
        <div className="bg-card-bg border-2 border-panel-border rounded-3xl p-6 md:p-8 shadow-xl space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-panel-border pb-5">
            <div>
              <div className="inline-flex items-center gap-2 text-xs font-extrabold text-rose-600 dark:text-rose-400 uppercase tracking-wider mb-1">
                <span>🎮</span> Interactive Live Simulator
              </div>
              <h2 className="text-xl md:text-2xl font-black tracking-tight">
                Experience the Study-Hall Seat Matrix
              </h2>
              <p className="text-xs text-text-muted mt-0.5">
                Click any seat to inspect, test booking a free seat, or clear an overdue fee in real time.
              </p>
            </div>

            {/* Interactive Status Filter & Legend */}
            <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
              {(
                [
                  { id: "all", label: "All (24)" },
                  { id: "free", label: "🟢 Free" },
                  { id: "full_day", label: "🔴 Full Day" },
                  { id: "half_day", label: "🟠 Partial" },
                  { id: "double_shift", label: "🟣 Multi-Shift" },
                  { id: "due", label: "🔵 Due Fee" },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  onClick={() => setSeatFilter(f.id)}
                  className={`px-2.5 py-1 rounded-xl font-bold border transition cursor-pointer ${
                    seatFilter === f.id
                      ? "bg-rose-600 text-white border-rose-600 shadow-xs"
                      : "bg-background text-text-muted border-panel-border hover:text-text-main"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* 24-Seat Simulator Grid */}
          <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 gap-2.5">
            {filteredDemoSeats.map((s, idx) => {
              let color = "bg-emerald-100 text-emerald-950 border-2 border-emerald-400 hover:bg-emerald-200 hover:border-emerald-500 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border dark:border-emerald-500/20 dark:hover:bg-emerald-500/20 dark:hover:border-emerald-500/40";
              let label = "Free";
              if (s.status === "full_day") {
                color = "bg-rose-100 text-rose-950 border-2 border-rose-400 hover:bg-rose-200 hover:border-rose-500 dark:bg-rose-500/15 dark:text-rose-400 dark:border dark:border-rose-500/30 dark:hover:bg-rose-500/25 dark:hover:border-rose-500/50";
                label = "Full Day";
              } else if (s.status === "half_day") {
                color = "bg-orange-100 text-orange-950 border-2 border-orange-400 hover:bg-orange-200 hover:border-orange-500 dark:bg-orange-500/15 dark:text-orange-400 dark:border dark:border-orange-500/30 dark:hover:bg-orange-500/25 dark:hover:border-orange-500/50";
                label = "Partial";
              } else if (s.status === "double_shift") {
                color = "bg-purple-100 text-purple-950 border-2 border-purple-400 hover:bg-purple-200 hover:border-purple-500 dark:bg-purple-500/15 dark:text-purple-300 dark:border dark:border-purple-500/40 dark:hover:bg-purple-500/25 dark:hover:border-purple-500/60";
                label = "Full (Multi)";
              } else if (s.status === "due") {
                color = "bg-blue-100 text-blue-950 border-2 border-blue-400 hover:bg-blue-200 hover:border-blue-500 dark:bg-blue-500/15 dark:text-blue-400 dark:border dark:border-blue-500/40 dark:hover:bg-blue-500/25 dark:hover:border-blue-500/60";
                label = "Due";
              }

              const isSelected = selectedSeat?.id === s.id;

              return (
                <button
                  key={s.id}
                  onClick={() => handleSeatClick(s)}
                  style={{ animationDelay: isAppStarting ? `${idx * 15}ms` : undefined }}
                  className={`${isAppStarting ? "animate-seat-start" : ""} ${isSelected ? "ring-2 ring-rose-500 ring-offset-2 ring-offset-card-bg" : ""} aspect-square rounded-2xl flex flex-col items-center justify-center p-2 text-xs font-bold transition-all hover:scale-105 cursor-pointer shadow-xs ${color}`}
                >
                  <span className="font-mono text-sm font-black">#{s.id}</span>
                  <span className="text-[9px] font-extrabold uppercase mt-0.5 opacity-90">{label}</span>
                </button>
              );
            })}
          </div>

          {/* Interactive Seat Inspector Detail Box */}
          {selectedSeat && (
            <div className="p-4 rounded-2xl bg-background border border-panel-border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div>
                <span className="font-extrabold text-sm text-text-main">
                  Seat #{selectedSeat.id} Inspection:
                </span>{" "}
                <span className="font-bold text-rose-600 dark:text-rose-400">
                  {selectedSeat.studentName || "Available to Allocate"}
                </span>{" "}
                {selectedSeat.shift && (
                  <span className="text-text-muted">({selectedSeat.shift})</span>
                )}
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {selectedSeat.status === "free" && (
                  <button
                    onClick={() => simulateBookSeat(selectedSeat.id)}
                    className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-xs transition cursor-pointer"
                  >
                    + Simulate Booking
                  </button>
                )}
                {selectedSeat.status === "due" && (
                  <button
                    onClick={() => simulateClearDue(selectedSeat.id)}
                    className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold shadow-xs transition cursor-pointer"
                  >
                    ✓ Mark Fee Paid
                  </button>
                )}
                <button
                  onClick={resetSimulator}
                  className="px-3 py-1.5 rounded-xl border border-panel-border bg-card-bg hover:bg-neutral-500/10 text-text-muted text-xs font-bold transition cursor-pointer"
                >
                  ↺ Reset
                </button>
                <Link
                  href="/signup"
                  className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow-xs transition"
                >
                  Create Your Matrix →
                </Link>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 3b. Interactive Product Showcase Tabs */}
      <ProductShowcaseSection />

      {/* 4. The 8 Pillars (Features) */}
      <section id="features" className="py-16 px-4 md:px-8 max-w-7xl mx-auto space-y-12">
        <div className="text-center space-y-2 max-w-2xl mx-auto">
          <div className="text-xs font-extrabold uppercase tracking-wider text-rose-600 dark:text-rose-400">
            Why Modern Libraries Switch
          </div>
          <h2 className="text-2xl sm:text-3xl md:text-4xl font-black tracking-tight">
            Engineered Specifically for Indian Study Hubs
          </h2>
          <p className="text-xs md:text-sm text-text-muted">
            Generic hotel or gym software fails in libraries because study halls have unique shift overlaps and cash collection habits.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          <div className="bg-card-bg border border-panel-border rounded-3xl p-6 shadow-sm space-y-3 hover:border-rose-500/30 transition-all">
            <div className="w-12 h-12 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-2xl flex items-center justify-center">
              🪑
            </div>
            <h3 className="font-black text-base text-text-main">Zero Seat Clashes</h3>
            <p className="text-xs text-text-muted leading-relaxed">
              2 students sharing 1 seat across Morning and Evening shifts? Our smart double-shift logic tracks both students seamlessly without collisions.
            </p>
          </div>

          <div className="bg-card-bg border border-panel-border rounded-3xl p-6 shadow-sm space-y-3 hover:border-emerald-500/30 transition-all">
            <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-2xl flex items-center justify-center">
              🔊
            </div>
            <h3 className="font-black text-base text-text-main">0% Fee Soundbox UPI</h3>
            <p className="text-xs text-text-muted leading-relaxed">
              Never pay 2% to Razorpay. Money deposits directly into your Paytm/PhonePe soundbox bank account, and the desk captures the UTR/reference for quick manual verification.
            </p>
          </div>

          <div className="bg-card-bg border border-panel-border rounded-3xl p-6 shadow-sm space-y-3 hover:border-sky-500/30 transition-all">
            <div className="w-12 h-12 rounded-2xl bg-sky-500/10 border border-sky-500/20 text-2xl flex items-center justify-center">
              🚪
            </div>
            <h3 className="font-black text-base text-text-main">Door QR Self-Admission</h3>
            <p className="text-xs text-text-muted leading-relaxed">
              Stick your printable QR poster on your glass door. Students scan, pick their shift, pay on phone, and desk staff clicks 1-click &quot;Approve&quot;.
            </p>
          </div>

          <div className="bg-card-bg border border-panel-border rounded-3xl p-6 shadow-sm space-y-3 hover:border-amber-500/30 transition-all">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-2xl flex items-center justify-center">
              📱
            </div>
            <h3 className="font-black text-base text-text-main">Digital ID &amp; Student Portal</h3>
            <p className="text-xs text-text-muted leading-relaxed">
              Printable student ID cards, digital fee receipts, and a self-service portal sent straight to the student&apos;s WhatsApp.
            </p>
          </div>

          <div className="bg-card-bg border border-panel-border rounded-3xl p-6 shadow-sm space-y-3 hover:border-indigo-500/30 transition-all">
            <div className="w-12 h-12 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 text-2xl flex items-center justify-center">
              🌐
            </div>
            <h3 className="font-black text-base text-text-main">Free Library Website</h3>
            <p className="text-xs text-text-muted leading-relaxed">
              Get an instant branded subdomain site with your own photos, shift fee calculator, Google Maps, and WhatsApp inquiry button.
            </p>
          </div>

          <div className="bg-card-bg border border-panel-border rounded-3xl p-6 shadow-sm space-y-3 hover:border-rose-500/30 transition-all">
            <div className="w-12 h-12 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-2xl flex items-center justify-center">
              🔔
            </div>
            <h3 className="font-black text-base text-text-main">Due-Fee &amp; Renewal Alerts</h3>
            <p className="text-xs text-text-muted leading-relaxed">
              Spot expiring seats and pending dues in one click, and send polite pre-filled WhatsApp renewal reminders in seconds.
            </p>
          </div>

          <div className="bg-card-bg border border-panel-border rounded-3xl p-6 shadow-sm space-y-3 hover:border-emerald-500/30 transition-all">
            <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-2xl flex items-center justify-center">
              📊
            </div>
            <h3 className="font-black text-base text-text-main">Owner Revenue &amp; Expenses</h3>
            <p className="text-xs text-text-muted leading-relaxed">
              Track monthly collections, rent/electricity expenses, and net profit with strict Owner vs. Staff password separation.
            </p>
          </div>

          <div className="bg-card-bg border border-panel-border rounded-3xl p-6 shadow-sm space-y-3 hover:border-sky-500/30 transition-all">
            <div className="w-12 h-12 rounded-2xl bg-sky-500/10 border border-sky-500/20 text-2xl flex items-center justify-center">
              💾
            </div>
            <h3 className="font-black text-base text-text-main">1-Click Excel &amp; DB Backups</h3>
            <p className="text-xs text-text-muted leading-relaxed">
              Import your existing student register in minutes and export formatted Excel (.xlsx), CSV, or full JSON snapshots anytime.
            </p>
          </div>
        </div>

        {/* Visual Environment Cards using local photography */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4">
          <div className="relative overflow-hidden rounded-3xl border border-panel-border min-h-[240px] flex items-end p-6 shadow-md group">
            <img
              src="/images/hero-bright-campus.jpg"
              alt="Daytime study hall seats"
              className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/45 to-transparent" />
            <div className="relative z-10 text-white space-y-1">
              <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-200 border border-amber-400/30">
                Day &amp; Multi-Shift Ready
              </span>
              <h3 className="text-lg font-black">Custom Floor Zones &amp; Flexible Shifts</h3>
              <p className="text-xs text-slate-200 max-w-md">
                Organize Ground Floor, Silent Hall, or AC Cabins with custom shift timings and floating passes.
              </p>
            </div>
          </div>

          <div className="relative overflow-hidden rounded-3xl border border-panel-border min-h-[240px] flex items-end p-6 shadow-md group">
            <img
              src="/images/hero-night-focus.jpg"
              alt="Night focus study library"
              className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/45 to-transparent" />
            <div className="relative z-10 text-white space-y-1">
              <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-rose-500/20 text-rose-200 border border-rose-400/30">
                24×7 Owner Visibility
              </span>
              <h3 className="text-lg font-black">Keep Your Exact Register IDs</h3>
              <p className="text-xs text-slate-200 max-w-md">
                Every library has its own private locker—preserve your physical register IDs and monitor collections from anywhere.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 5. How It Works Section */}
      <section id="how-it-works" className="py-16 px-4 md:px-8 bg-neutral-500/5 border-y border-panel-border">
        <div className="max-w-5xl mx-auto space-y-12">
          <div className="text-center space-y-2">
            <div className="text-xs font-extrabold uppercase tracking-wider text-rose-600 dark:text-rose-400">
              Effortless Setup
            </div>
            <h2 className="text-2xl sm:text-3xl font-black tracking-tight">
              From Signup to Live Operations in 3 Minutes
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-card-bg border border-panel-border rounded-3xl p-6 text-center space-y-3 shadow-xs">
              <div className="w-10 h-10 rounded-full bg-rose-600 text-white font-black text-sm flex items-center justify-center mx-auto shadow-md">
                1
              </div>
              <h3 className="font-extrabold text-sm text-text-main">Register in 60s</h3>
              <p className="text-xs text-text-muted leading-relaxed">
                Choose your total seat count, your custom URL slug, and define your shift hours (Morning, Evening, Full Day).
              </p>
            </div>

            <div className="bg-card-bg border border-panel-border rounded-3xl p-6 text-center space-y-3 shadow-xs">
              <div className="w-10 h-10 rounded-full bg-rose-600 text-white font-black text-sm flex items-center justify-center mx-auto shadow-md">
                2
              </div>
              <h3 className="font-extrabold text-sm text-text-main">Print Door Poster</h3>
              <p className="text-xs text-text-muted leading-relaxed">
                Click 1 button in your Owner Dashboard to generate a high-res A4 poster and stick it on your front door.
              </p>
            </div>

            <div className="bg-card-bg border border-panel-border rounded-3xl p-6 text-center space-y-3 shadow-xs">
              <div className="w-10 h-10 rounded-full bg-rose-600 text-white font-black text-sm flex items-center justify-center mx-auto shadow-md">
                3
              </div>
              <h3 className="font-extrabold text-sm text-text-main">Watch Seats Fill Up</h3>
              <p className="text-xs text-text-muted leading-relaxed">
                Students scan, pay to your soundbox, and your receptionist gets instant alerts to allocate seats in 1 click.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 5b. City-wise Public Library Directory */}
      <LibraryDirectorySection />

      {/* 6. Transparent Pricing */}
      <section id="pricing" className="py-20 px-4 md:px-8 max-w-6xl mx-auto space-y-12">
        <div className="text-center space-y-2 max-w-xl mx-auto">
          <div className="text-xs font-extrabold uppercase tracking-wider text-rose-600 dark:text-rose-400">
            Simple, Honest Pricing
          </div>
          <h2 className="text-3xl font-black tracking-tight">
            Costs Less Than 1 Student Fee
          </h2>
          <p className="text-xs text-text-muted">
            Start with a 21-day free trial. No credit card required.
          </p>
        </div>

        {/* Pricing Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 max-w-5xl mx-auto">
          {/* Card 1: Starter (Up to 100 seats) */}
          <div className="bg-card-bg border border-panel-border rounded-3xl p-7 shadow-sm space-y-6 flex flex-col justify-between">
            <div className="space-y-4">
              <div>
                <h3 className="font-black text-lg text-text-main">Starter Library</h3>
                <p className="text-xs text-text-muted mt-0.5">Up to 100 seats • Full Desk &amp; Portal.</p>
              </div>

              <div className="flex items-baseline gap-1">
                <span className="text-3xl sm:text-4xl font-black font-mono">₹299</span>
                <span className="text-xs text-text-muted font-semibold">/ month</span>
              </div>

              <ul className="space-y-2.5 text-xs text-text-muted">
                <li className="flex items-center gap-2 text-text-main font-medium">
                  <span className="text-emerald-500 font-bold">✓</span> Up to 100 Study Seats
                </li>
                <li className="flex items-center gap-2 text-text-main font-medium">
                  <span className="text-emerald-500 font-bold">✓</span> Public Library Website + Subdomain
                </li>
                <li className="flex items-center gap-2 text-text-main font-medium">
                  <span className="text-emerald-500 font-bold">✓</span> Door QR Admissions &amp; Fee Verification
                </li>
                <li className="flex items-center gap-2 text-text-main font-medium">
                  <span className="text-emerald-500 font-bold">✓</span> Free WhatsApp Alerts &amp; ID Cards
                </li>
              </ul>
            </div>

            <Link
              href="/signup"
              className="w-full py-3.5 rounded-2xl border border-panel-border bg-card-bg hover:bg-neutral-500/10 text-xs font-bold transition text-center block"
            >
              Start 21-Day Free Trial →
            </Link>
          </div>

          {/* Card 2: Pro (100+ seats) */}
          <div className="bg-card-bg border-2 border-rose-500/50 rounded-3xl p-7 shadow-xl space-y-6 relative flex flex-col justify-between">
            <div className="absolute -top-3.5 right-6 px-3 py-1 rounded-full bg-rose-600 text-white text-[10px] font-black uppercase tracking-wider shadow-sm">
              Most Popular
            </div>

            <div className="space-y-4">
              <div>
                <h3 className="font-black text-lg text-text-main">Growth Pro</h3>
                <p className="text-xs text-text-muted mt-0.5">For large libraries with 100+ seats.</p>
              </div>

              <div className="flex items-baseline gap-1">
                <span className="text-3xl sm:text-4xl font-black font-mono">₹599</span>
                <span className="text-xs text-text-muted font-semibold">/ month flat</span>
              </div>

              <ul className="space-y-2.5 text-xs text-text-muted">
                <li className="flex items-center gap-2 text-text-main font-medium">
                  <span className="text-emerald-500 font-bold">✓</span> Unlimited Seats (100 to 500+)
                </li>
                <li className="flex items-center gap-2 text-text-main font-medium">
                  <span className="text-emerald-500 font-bold">✓</span> Custom Branded Domain Support
                </li>
                <li className="flex items-center gap-2 text-text-main font-medium">
                  <span className="text-emerald-500 font-bold">✓</span> Owner &amp; Staff Audit Logs + P&amp;L
                </li>
                <li className="flex items-center gap-2 text-text-main font-medium">
                  <span className="text-emerald-500 font-bold">✓</span> Priority Onboarding &amp; Backups
                </li>
              </ul>
            </div>

            <Link
              href="/signup"
              className="w-full py-3.5 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white font-extrabold text-xs shadow-md transition active:scale-95 text-center block"
            >
              Start 21-Day Free Trial →
            </Link>
          </div>

          {/* Card 3: Extra Branch Bundle */}
          <div className="bg-card-bg border border-emerald-500/30 rounded-3xl p-7 shadow-sm space-y-6 relative flex flex-col justify-between">
            <div className="absolute -top-3.5 right-6 px-3 py-1 rounded-full bg-emerald-600 text-white text-[10px] font-black uppercase tracking-wider shadow-sm">
              66% Off Add-On
            </div>

            <div className="space-y-4">
              <div>
                <h3 className="font-black text-lg text-text-main">Multi-Branch Bundle</h3>
                <p className="text-xs text-text-muted mt-0.5">For 2nd, 3rd+ branches of the same owner.</p>
              </div>

              <div className="flex items-baseline gap-1">
                <span className="text-3xl sm:text-4xl font-black font-mono">+₹199</span>
                <span className="text-xs text-text-muted font-semibold">/ extra branch / mo</span>
              </div>

              <ul className="space-y-2.5 text-xs text-text-muted">
                <li className="flex items-center gap-2 text-text-main font-medium">
                  <span className="text-emerald-500 font-bold">✓</span> Isolated Desk, Seats &amp; Staff
                </li>
                <li className="flex items-center gap-2 text-text-main font-medium">
                  <span className="text-emerald-500 font-bold">✓</span> Dedicated Subdomain &amp; Website
                </li>
                <li className="flex items-center gap-2 text-text-main font-medium">
                  <span className="text-emerald-500 font-bold">✓</span> Independent UPI &amp; Fee Ledger
                </li>
                <li className="flex items-center gap-2 text-text-main font-medium">
                  <span className="text-emerald-500 font-bold">✓</span> 21-Day Free Trial Included
                </li>
              </ul>
            </div>

            <Link
              href="/signup"
              className="w-full py-3.5 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-xs font-bold transition text-center block"
            >
              Add Branch Free (21 Days) →
            </Link>
          </div>
        </div>

        {/* Interactive UPI Savings Calculator */}
        <SavingsCalculatorSection />

        {/* Dedicated PWA App Download Banner */}
        <div className="bg-gradient-to-r from-rose-500/10 via-amber-500/10 to-rose-500/10 border-2 border-rose-500/30 rounded-3xl p-6 sm:p-8 max-w-3xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-6 shadow-sm">
          <div className="flex items-center gap-4 text-center sm:text-left">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-rose-500 to-amber-500 p-0.5 shadow-md shrink-0 flex items-center justify-center overflow-hidden mx-auto sm:mx-0">
              <div className="w-full h-full bg-background rounded-[14px] flex items-center justify-center">
                <span className="text-2xl">📱</span>
              </div>
            </div>
            <div className="space-y-1">
              <div className="flex items-center justify-center sm:justify-start gap-2 flex-wrap">
                <h3 className="font-black text-base text-text-main">
                  Download LibraryOS Mobile App (PWA)
                </h3>
                <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-700 dark:text-emerald-300">
                  Free &bull; &lt;2MB
                </span>
              </div>
              <p className="text-xs text-text-muted max-w-md leading-relaxed">
                Install directly on Android, iPhone, or Desktop for 1-tap full-screen reception desk access and instant live fee &amp; seat alerts.
              </p>
            </div>
          </div>

          <button
            onClick={triggerPWAInstall}
            className="w-full sm:w-auto px-6 py-3.5 rounded-2xl bg-gradient-to-r from-rose-600 to-rose-700 hover:from-rose-500 hover:to-rose-600 text-white font-extrabold text-xs shadow-lg shadow-rose-600/25 transition active:scale-95 text-center flex items-center justify-center gap-2 cursor-pointer shrink-0"
          >
            <span>📲</span>
            <span>Download / Install App</span>
          </button>
        </div>
      </section>

      {/* 6b. FAQ Section */}
      <FaqSection />

      {/* 6c. Privacy & Ownership Assurance Strip */}
      <section className="px-4 md:px-8 pb-12 max-w-5xl mx-auto">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-card-bg border border-panel-border rounded-2xl p-5 space-y-1.5 shadow-xs">
            <div className="text-base font-black text-text-main flex items-center gap-2">
              <span>🔐</span> Isolated Library Lockers
            </div>
            <p className="text-xs text-text-muted leading-relaxed">
              Your Student IDs, receipts, and seat maps are strictly isolated per library at both the API and database layers.
            </p>
          </div>
          <div className="bg-card-bg border border-panel-border rounded-2xl p-5 space-y-1.5 shadow-xs">
            <div className="text-base font-black text-text-main flex items-center gap-2">
              <span>📒</span> Keep Your Register IDs
            </div>
            <p className="text-xs text-text-muted leading-relaxed">
              Never renumber your physical register. Import existing IDs as-is and edit any student ID with live clash checks.
            </p>
          </div>
          <div className="bg-card-bg border border-panel-border rounded-2xl p-5 space-y-1.5 shadow-xs">
            <div className="text-base font-black text-text-main flex items-center gap-2">
              <span>📤</span> 1-Click Data Export
            </div>
            <p className="text-xs text-text-muted leading-relaxed">
              No lock-in ever. Download your full Excel (.xlsx), CSV, or JSON backup anytime straight from Owner Settings.
            </p>
          </div>
        </div>
      </section>

      {/* 6d. Final Sales CTA Banner */}
      <section className="px-4 md:px-8 pb-20 max-w-5xl mx-auto">
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-rose-600 via-rose-700 to-amber-600 text-white p-8 sm:p-12 text-center space-y-5 shadow-2xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 border border-white/25 text-[11px] font-extrabold uppercase tracking-wider">
            <span>🚀</span> 21-Day Free Trial • No Card Needed
          </div>
          <h2 className="text-2xl sm:text-4xl font-black tracking-tight max-w-2xl mx-auto">
            Ready to Retire Your Paper Registers?
          </h2>
          <p className="text-xs sm:text-sm text-rose-100 max-w-xl mx-auto leading-relaxed">
            Set up your study library in under 3 minutes, test every feature free for 21 days, and keep 100% of your student fees.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
            <Link
              href="/signup"
              className="w-full sm:w-auto px-7 py-3.5 rounded-2xl bg-white text-rose-700 hover:bg-rose-50 font-extrabold text-xs shadow-md transition active:scale-95"
            >
              Start 21-Day Free Trial →
            </Link>
            <Link
              href="/l/demo-library"
              className="w-full sm:w-auto px-6 py-3.5 rounded-2xl border border-white/35 bg-white/10 hover:bg-white/20 text-white font-bold text-xs transition"
            >
              Explore Live Demo Desk ↗
            </Link>
            <Link
              href="/contact"
              className="w-full sm:w-auto px-5 py-3.5 rounded-2xl border border-white/25 bg-black/15 hover:bg-black/25 text-white font-bold text-xs transition"
            >
              Talk to Support
            </Link>
          </div>
          <p className="text-[11px] text-rose-100/90 pt-1">
            Setup in 3 minutes • Works on Mobile &amp; Laptop • Cancel anytime
          </p>
        </div>
      </section>

      {/* 7. Multi-Column SaaS Footer */}
      <footer className="border-t border-panel-border bg-card-bg/40 py-12 px-4 md:px-8 text-xs text-text-muted">
        <div className="max-w-7xl mx-auto space-y-10">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
            {/* Brand Column */}
            <div className="space-y-3">
              <div className="flex items-center gap-2.5">
                <img
                  src="/libraryos-logo.png"
                  alt="LibraryOS"
                  className="w-8 h-8 rounded-xl object-contain bg-white p-0.5 border border-panel-border"
                />
                <span className="font-extrabold text-sm text-text-main tracking-widest">LIBRARYOS</span>
              </div>
              <p className="text-xs text-text-muted leading-relaxed">
                The operating system for Indian self-study libraries—seats, shifts, Soundbox UPI billing, QR admissions, and digital passes.
              </p>
              <div className="flex items-center gap-2 pt-1">
                <ThemeToggle />
                <button
                  onClick={triggerPWAInstall}
                  className="px-3 py-1.5 rounded-xl border border-panel-border bg-background hover:bg-neutral-500/10 text-text-main text-xs font-bold transition cursor-pointer"
                >
                  📲 Install App
                </button>
              </div>
            </div>

            {/* Product Column */}
            <div className="space-y-2.5">
              <h4 className="font-black text-text-main uppercase tracking-wider text-[11px]">Product</h4>
              <ul className="space-y-2">
                <li><a href="#interactive-demo" className="hover:text-text-main transition">Seat Matrix Simulator</a></li>
                <li><a href="#showcase" className="hover:text-text-main transition">Product Tour</a></li>
                <li><a href="#features" className="hover:text-text-main transition">Features</a></li>
                <li><a href="#directory" className="hover:text-text-main transition">Find Libraries</a></li>
                <li><Link href="/l/demo-library" className="hover:text-text-main transition text-rose-600 dark:text-rose-400 font-bold">✨ Live Demo Desk</Link></li>
              </ul>
            </div>

            {/* Owners Column */}
            <div className="space-y-2.5">
              <h4 className="font-black text-text-main uppercase tracking-wider text-[11px]">For Owners</h4>
              <ul className="space-y-2">
                <li><Link href="/signup" className="hover:text-text-main transition">Start 21-Day Free Trial</Link></li>
                <li><Link href="/login" className="hover:text-text-main transition">Client Sign In</Link></li>
                <li><a href="#pricing" className="hover:text-text-main transition">Pricing &amp; UPI Calculator</a></li>
                <li><a href="#faq" className="hover:text-text-main transition">FAQ</a></li>
              </ul>
            </div>

            {/* Support & Legal Column */}
            <div className="space-y-2.5">
              <h4 className="font-black text-text-main uppercase tracking-wider text-[11px]">Support &amp; Legal</h4>
              <ul className="space-y-2">
                <li><Link href="/contact" className="hover:text-text-main transition">Contact &amp; Onboarding</Link></li>
                <li><a href={`mailto:${SUPPORT_EMAIL}`} className="hover:text-text-main transition font-mono">{SUPPORT_EMAIL}</a></li>
                <li><Link href="/terms" className="hover:text-text-main transition">Terms of Service</Link></li>
                <li><Link href="/privacy" className="hover:text-text-main transition">Privacy Policy</Link></li>
                <li><Link href="/refund" className="hover:text-text-main transition">Refund Policy</Link></li>
              </ul>
            </div>
          </div>

          <div className="pt-6 border-t border-panel-border flex flex-col sm:flex-row items-center justify-between gap-3 text-[11px]">
            <span>© {new Date().getFullYear()} LibraryOS. Built for Indian Study Libraries.</span>
            <span className="text-text-muted">Per-Library Isolated Data • 0% UPI Gateway Fee</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
