"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { Volume2, VolumeX } from "lucide-react";
import { triggerPWAInstall } from "@/lib/PWAInstallPrompt";
import ThemeToggle from "@/lib/ThemeToggle";
import { SUPPORT_EMAIL, HOME_SOCIAL_LINKS, whatsappLink } from "@/lib/site";
import SocialIconsRow from "@/lib/SocialIconsRow";
import LibraryDirectorySection from "@/components/LibraryDirectorySection";
import { ProductShowcaseSection, SavingsCalculatorSection, FaqSection } from "@/components/LandingShowcase";
import HomeFloatingAiGuide, { useHinglishVoiceover } from "@/components/HomeFloatingAiGuide";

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

const FILTER_OPTIONS: ReadonlyArray<{ id: SeatFilter; label: string; dot: string }> = [
  { id: "all", label: "All (24)", dot: "bg-foreground/40" },
  { id: "free", label: "Free", dot: "bg-emerald-500" },
  { id: "full_day", label: "Full Day", dot: "bg-rose-500" },
  { id: "half_day", label: "Partial", dot: "bg-orange-500" },
  { id: "double_shift", label: "Multi-Shift", dot: "bg-purple-500" },
  { id: "due", label: "Due Fee", dot: "bg-sky-500" },
];

export default function SaaSMarketingLandingPage() {
  const [demoSeats, setDemoSeats] = useState<DemoSeat[]>(INITIAL_DEMO_SEATS);
  const [selectedSeat, setSelectedSeat] = useState<DemoSeat | null>(INITIAL_DEMO_SEATS[1]);
  const [seatFilter, setSeatFilter] = useState<SeatFilter>("all");
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [isAppStarting, setIsAppStarting] = useState<boolean>(true);
  const headerRef = useRef<HTMLElement | null>(null);
  const { playing: tourPlaying, loadingAudio: tourLoading, togglePlay: toggleTourAudio } = useHinglishVoiceover();

  const demoWaUrl = whatsappLink("Hi! I saw KaroPadhai and would like a quick 5-minute demo for my study library.");

  useEffect(() => {
    const t = setTimeout(() => setIsAppStarting(false), 700);
    return () => clearTimeout(t);
  }, []);

  // Progressive-enhancement fallback for browsers without CSS scroll-state queries
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (CSS.supports("container-type", "scroll-state")) return;

    let lastY = window.scrollY;
    const onScroll = () => {
      const bar = headerRef.current;
      if (!bar) return;
      const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
      const y = Math.max(0, Math.min(window.scrollY, maxScroll));
      if (y === lastY) return;
      bar.classList.toggle("is-hidden", y > lastY && y > bar.offsetHeight);
      lastY = y;
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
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

  const freeCount = demoSeats.filter((s) => s.status === "free").length;
  const dueCount = demoSeats.filter((s) => s.status === "due").length;

  return (
    <div className="min-h-screen bg-background text-foreground selection:bg-rose-500 selection:text-white">
      {/* 1. Minimalist Smart Sticky Header (auto-hides on scroll down) */}
      <header
        ref={headerRef}
        data-menu-open={mobileMenuOpen ? "true" : "false"}
        className="smart-header sticky top-0 z-50 bg-background/85 backdrop-blur-xl border-b border-panel-border/80 px-3 sm:px-4 md:px-8"
      >
        <div className="max-w-7xl mx-auto h-16 flex items-center justify-between gap-2 sm:gap-4 min-w-0">
          <Link href="/" className="flex items-center gap-2 sm:gap-2.5 group min-w-0 shrink">
            <img
              src="/libraryos-logo.png"
              alt="KaroPadhai"
              width={36}
              height={36}
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl object-contain bg-white p-0.5 border border-panel-border shadow-xs group-hover:scale-105 transition-transform shrink-0"
            />
            <span className="font-black text-xs sm:text-sm tracking-[0.08em] sm:tracking-[0.12em] text-foreground truncate">
              KARO<span className="text-rose-600 dark:text-rose-400">PADHAI</span>
            </span>
          </Link>

          {/* Compact Primary Navigation */}
          <nav aria-label="Primary" className="hidden lg:flex items-center gap-7 text-[13px] font-semibold text-text-muted">
            <a href="#interactive-demo" className="hover:text-foreground transition-colors whitespace-nowrap">Simulator</a>
            <a href="#showcase" className="hover:text-foreground transition-colors whitespace-nowrap">Product</a>
            <a href="#features" className="hover:text-foreground transition-colors whitespace-nowrap">Features</a>
            <a href="#directory" className="hover:text-foreground transition-colors whitespace-nowrap">Libraries</a>
            <Link href="/student" className="hover:text-foreground transition-colors whitespace-nowrap">Students</Link>
            <a href="#pricing" className="hover:text-foreground transition-colors whitespace-nowrap">Pricing</a>
            <a href="#faq" className="hover:text-foreground transition-colors whitespace-nowrap">FAQ</a>
          </nav>

          {/* Clean Action Cluster */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={triggerPWAInstall}
              title="Download / Install KaroPadhai App"
              aria-label="Download KaroPadhai App"
              className="inline-flex items-center gap-1.5 px-2 sm:px-3.5 py-1.5 sm:py-2 rounded-full border border-rose-500/30 bg-rose-500/8 hover:bg-rose-500/16 text-rose-600 dark:text-rose-400 text-xs font-bold transition active:scale-95 cursor-pointer whitespace-nowrap"
            >
              <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 3v12" />
                <path d="m7 10 5 5 5-5" />
                <path d="M5 21h14" />
              </svg>
              <span className="hidden md:inline">Get App</span>
            </button>
            <ThemeToggle />
            <Link
              href="/login"
              className="hidden sm:inline-flex px-3.5 py-2 rounded-full text-[13px] font-semibold text-text-muted hover:text-foreground hover:bg-neutral-500/8 transition whitespace-nowrap"
            >
              Sign In
            </Link>
            <Link
              href="/signup"
              className="px-2.5 sm:px-5 py-1.5 sm:py-2.5 rounded-full bg-foreground text-background hover:opacity-90 text-[11px] sm:text-[13px] font-bold shadow-xs transition active:scale-95 whitespace-nowrap"
            >
              <span className="sm:hidden">Start Free</span>
              <span className="hidden sm:inline">Start Free Trial</span>
            </Link>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-nav-menu"
              aria-label="Toggle navigation menu"
              className="lg:hidden w-8 h-8 sm:w-9 sm:h-9 rounded-full border border-panel-border bg-card-bg flex items-center justify-center text-foreground cursor-pointer shrink-0"
            >
              {mobileMenuOpen ? (
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              ) : (
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                  <path d="M4 7h16M4 12h16M4 17h16" />
                </svg>
              )}
            </button>
          </div>
        </div>

        {/* Mobile Dropdown Navigation */}
        {mobileMenuOpen && (
          <nav
            id="mobile-nav-menu"
            aria-label="Mobile"
            className="lg:hidden py-4 border-t border-panel-border grid grid-cols-2 gap-2 text-xs font-bold"
          >
            <a href="#interactive-demo" onClick={() => setMobileMenuOpen(false)} className="px-3.5 py-2.5 rounded-xl bg-card-bg border border-panel-border text-foreground">Seat Simulator</a>
            <a href="#showcase" onClick={() => setMobileMenuOpen(false)} className="px-3.5 py-2.5 rounded-xl bg-card-bg border border-panel-border text-foreground">Product Tour</a>
            <a href="#features" onClick={() => setMobileMenuOpen(false)} className="px-3.5 py-2.5 rounded-xl bg-card-bg border border-panel-border text-foreground">Features</a>
            <a href="#directory" onClick={() => setMobileMenuOpen(false)} className="px-3.5 py-2.5 rounded-xl bg-card-bg border border-panel-border text-foreground">Find Libraries</a>
            <a href="#pricing" onClick={() => setMobileMenuOpen(false)} className="px-3.5 py-2.5 rounded-xl bg-card-bg border border-panel-border text-foreground">Pricing</a>
            <a href="#faq" onClick={() => setMobileMenuOpen(false)} className="px-3.5 py-2.5 rounded-xl bg-card-bg border border-panel-border text-foreground">FAQ</a>
            <Link href="/student" onClick={() => setMobileMenuOpen(false)} className="px-3.5 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-300">Student Portal</Link>
            <Link href="/l/demo-library" onClick={() => setMobileMenuOpen(false)} className="px-3.5 py-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400">Live Demo Desk</Link>
            <Link href="/login" onClick={() => setMobileMenuOpen(false)} className="col-span-2 px-3.5 py-2.5 rounded-xl bg-card-bg border border-panel-border text-foreground text-center">Owner / Staff Sign In</Link>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                triggerPWAInstall();
              }}
              className="col-span-2 px-3.5 py-2.5 rounded-xl bg-foreground text-background flex items-center justify-center gap-2 cursor-pointer"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 3v12" />
                <path d="m7 10 5 5 5-5" />
                <path d="M5 21h14" />
              </svg>
              <span>Download / Install KaroPadhai App</span>
            </button>
          </nav>
        )}
      </header>

      {/* 2. Wix-Style Asymmetric Split Editorial Hero */}
      <section className="hero-parallax-stage relative overflow-clip pt-12 pb-16 sm:pt-20 sm:pb-24 px-4 md:px-8">
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left Editorial Column */}
          <div className="lg:col-span-6 space-y-7 text-center lg:text-left">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-card-bg border border-panel-border shadow-2xs text-xs font-bold text-text-muted">
              <span className="w-2 h-2 rounded-full bg-emerald-500" aria-hidden="true" />
              <span>Karo Padhai • India&apos;s Study Library App</span>
            </div>

            <h1
              className="text-balance font-black tracking-[-0.035em] leading-[1.03] text-foreground"
              style={{ fontSize: "clamp(2.45rem, 5.2vw, 4.35rem)" }}
            >
              Run your study library{" "}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-rose-600 via-rose-500 to-amber-500">
                without the register.
              </span>
            </h1>

            <p className="text-pretty text-base sm:text-lg text-text-muted max-w-xl mx-auto lg:mx-0 leading-relaxed">
              The Indian study library management app for reading rooms. Track double-shift seats with zero clashes, collect fees via{" "}
              <strong className="text-foreground font-semibold">0% Soundbox UPI</strong>, launch your own branded library website, and send digital passes on WhatsApp.
            </p>

            {/* Primary + Secondary CTAs */}
            <div className="flex flex-col sm:flex-row items-center lg:items-start justify-center lg:justify-start gap-3 pt-1">
              <Link
                href="/signup"
                className="w-full sm:w-auto px-7 py-4 rounded-full bg-rose-600 hover:bg-rose-500 text-white font-bold text-sm shadow-lg shadow-rose-600/20 transition active:scale-[0.98] text-center"
              >
                Start 21-Day Free Trial →
              </Link>
              <Link
                href="/l/demo-library"
                className="w-full sm:w-auto px-7 py-4 rounded-full border border-panel-border bg-card-bg hover:border-foreground/25 text-foreground font-bold text-sm transition text-center"
              >
                Explore Live Demo ↗
              </Link>
            </div>

            {/* Hinglish AI Voiceover Tour Trigger */}
            <div className="flex justify-center lg:justify-start">
              <button
                type="button"
                onClick={() => toggleTourAudio()}
                disabled={tourLoading}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-indigo-500/10 hover:bg-indigo-500/18 border border-indigo-500/25 text-indigo-700 dark:text-indigo-300 text-xs font-bold transition cursor-pointer disabled:opacity-60"
              >
                {tourPlaying ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                <span>
                  {tourLoading
                    ? "Loading Hinglish AI Voiceover..."
                    : tourPlaying
                    ? "Stop Hinglish Website Tour"
                    : "🔊 Suno: Hinglish AI Tour (Website & Features)"}
                </span>
              </button>
            </div>

            {/* Subtle Secondary Support Link + Compact Metrics */}
            <div className="pt-2 flex flex-wrap items-center justify-center lg:justify-start gap-x-6 gap-y-2 text-xs text-text-muted">
              <span>No credit card required</span>
              <span className="text-panel-border" aria-hidden="true">•</span>
              <span>Setup in 3 minutes</span>
              <span className="text-panel-border" aria-hidden="true">•</span>
              {demoWaUrl ? (
                <a
                  href={demoWaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-foreground underline underline-offset-4 decoration-panel-border hover:decoration-rose-500 transition"
                >
                  WhatsApp for 5-min demo
                </a>
              ) : (
                <Link
                  href="/contact"
                  className="font-semibold text-foreground underline underline-offset-4 decoration-panel-border hover:decoration-rose-500 transition"
                >
                  Book a 5-min demo
                </Link>
              )}
            </div>
          </div>

          {/* Right Layered Visual Stage */}
          <div className="lg:col-span-6 relative">
            <div className="relative rounded-[32px] overflow-clip border border-panel-border shadow-2xl bg-slate-950 aspect-[4/3]">
              <img
                src="/images/hero-modern-hall.jpg"
                alt="Quiet modern Indian study library reading hall"
                fetchPriority="high"
                width={1200}
                height={900}
                className="hero-parallax-media w-full h-full object-cover"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-slate-950/65 via-transparent to-slate-950/15"
              />

              {/* Subtle Bottom Caption Inside Photo Frame */}
              <div className="absolute bottom-5 left-5 right-5 flex items-center justify-between gap-3 text-white">
                <div>
                  <div className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-amber-300">
                    karopadhai.com
                  </div>
                  <div className="text-sm sm:text-base font-bold">
                    Live Seat Matrix + Branded Public Website
                  </div>
                </div>
                <div className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/15 backdrop-blur-md border border-white/20 text-[11px] font-bold">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
                  <span>91% Full</span>
                </div>
              </div>
            </div>

            {/* Floating Glass Card 1 — Seat Availability */}
            <div className="hero-float-slow hidden sm:flex items-center gap-3 px-4 py-3 rounded-2xl bg-card-bg/92 backdrop-blur-xl border border-panel-border shadow-xl absolute -top-5 -left-6">
              <div className="w-9 h-9 rounded-xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <rect x="4" y="4" width="6" height="6" rx="1.5" />
                  <rect x="14" y="4" width="6" height="6" rx="1.5" />
                  <rect x="4" y="14" width="6" height="6" rx="1.5" />
                  <rect x="14" y="14" width="6" height="6" rx="1.5" />
                </svg>
              </div>
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-text-muted">Live Seats</div>
                <div className="text-xs font-black text-foreground tabular-nums">{freeCount} Free • 0 Clashes</div>
              </div>
            </div>

            {/* Floating Glass Card 2 — 0% Soundbox UPI */}
            <div className="hero-float-fast hidden sm:flex items-center gap-3 px-4 py-3 rounded-2xl bg-card-bg/92 backdrop-blur-xl border border-panel-border shadow-xl absolute -bottom-6 -right-4">
              <div className="w-9 h-9 rounded-xl bg-rose-500/12 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="M20 6 9 17l-5-5" />
                </svg>
              </div>
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-text-muted">Soundbox UPI</div>
                <div className="text-xs font-black text-foreground tabular-nums">₹900 Paid • ₹0 Fee</div>
              </div>
            </div>
          </div>
        </div>

        {/* Clean Horizontal Proof Band */}
        <div className="max-w-7xl mx-auto mt-16 pt-8 border-t border-panel-border grid grid-cols-2 lg:grid-cols-4 gap-6">
          <div>
            <div className="text-xl sm:text-2xl font-black tracking-tight text-foreground tabular-nums">50–500+</div>
            <div className="text-xs text-text-muted mt-0.5">Seats per library hall</div>
          </div>
          <div>
            <div className="text-xl sm:text-2xl font-black tracking-tight text-emerald-600 dark:text-emerald-400 tabular-nums">0%</div>
            <div className="text-xs text-text-muted mt-0.5">Payment gateway commission</div>
          </div>
          <div>
            <div className="text-xl sm:text-2xl font-black tracking-tight text-foreground">Isolated</div>
            <div className="text-xs text-text-muted mt-0.5">Private per-library locker</div>
          </div>
          <div>
            <div className="text-xl sm:text-2xl font-black tracking-tight text-foreground">Instant</div>
            <div className="text-xs text-text-muted mt-0.5">WhatsApp passes &amp; receipts</div>
          </div>
        </div>
      </section>

      {/* 3. Interactive Live Seat Matrix Simulator */}
      <section id="interactive-demo" aria-labelledby="simulator-heading" className="scroll-reveal py-20 px-4 md:px-8 max-w-6xl mx-auto">
        <div className="bg-card-bg border border-panel-border rounded-[32px] p-6 sm:p-10 shadow-sm space-y-7">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 pb-6 border-b border-panel-border">
            <div className="space-y-2 max-w-lg">
              <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-rose-600 dark:text-rose-400">
                Live Interactive Simulator
              </p>
              <h2
                id="simulator-heading"
                className="text-balance font-black tracking-[-0.03em] leading-[1.08] text-foreground"
                style={{ fontSize: "clamp(1.65rem, 3.2vw, 2.35rem)" }}
              >
                Click any seat to test it.
              </h2>
              <p className="text-sm text-text-muted">
                Book a free seat, inspect multi-shift overlaps, or clear {dueCount} overdue fee{dueCount === 1 ? "" : "s"} in real time.
              </p>
            </div>

            {/* Balanced Filter Pills */}
            <div className="pill-balance items-center gap-1.5 text-xs">
              {FILTER_OPTIONS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setSeatFilter(f.id)}
                  className={`px-3 py-1.5 rounded-full font-bold border transition cursor-pointer inline-flex items-center gap-1.5 ${
                    seatFilter === f.id
                      ? "bg-foreground text-background border-foreground"
                      : "bg-background text-text-muted border-panel-border hover:text-foreground"
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full ${seatFilter === f.id ? "bg-rose-400" : f.dot}`} aria-hidden="true" />
                  <span>{f.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* 24-Seat Simulator Grid */}
          <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 gap-2.5 sm:gap-3">
            {filteredDemoSeats.map((s, idx) => {
              let color = "bg-emerald-50 text-emerald-950 border border-emerald-300 hover:bg-emerald-100 dark:bg-emerald-500/12 dark:text-emerald-300 dark:border-emerald-500/25 dark:hover:bg-emerald-500/20";
              let label = "Free";
              if (s.status === "full_day") {
                color = "bg-rose-50 text-rose-950 border border-rose-300 hover:bg-rose-100 dark:bg-rose-500/12 dark:text-rose-300 dark:border-rose-500/25 dark:hover:bg-rose-500/20";
                label = "Full Day";
              } else if (s.status === "half_day") {
                color = "bg-orange-50 text-orange-950 border border-orange-300 hover:bg-orange-100 dark:bg-orange-500/12 dark:text-orange-300 dark:border-orange-500/25 dark:hover:bg-orange-500/20";
                label = "Partial";
              } else if (s.status === "double_shift") {
                color = "bg-purple-50 text-purple-950 border border-purple-300 hover:bg-purple-100 dark:bg-purple-500/14 dark:text-purple-300 dark:border-purple-500/30 dark:hover:bg-purple-500/22";
                label = "2× Shift";
              } else if (s.status === "due") {
                color = "bg-sky-50 text-sky-950 border border-sky-300 hover:bg-sky-100 dark:bg-sky-500/14 dark:text-sky-300 dark:border-sky-500/30 dark:hover:bg-sky-500/22";
                label = "Due";
              }

              const isSelected = selectedSeat?.id === s.id;

              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => handleSeatClick(s)}
                  style={{ animationDelay: isAppStarting ? `${idx * 14}ms` : undefined }}
                  className={`${isAppStarting ? "animate-seat-start" : ""} ${isSelected ? "ring-2 ring-rose-600 ring-offset-2 ring-offset-card-bg" : ""} aspect-square rounded-2xl flex flex-col items-center justify-center p-2 font-bold transition-transform hover:scale-[1.04] active:scale-[0.98] cursor-pointer ${color}`}
                >
                  <span className="font-mono text-sm font-black tabular-nums">#{s.id}</span>
                  <span className="text-[9px] font-extrabold uppercase tracking-wide mt-0.5 opacity-85">{label}</span>
                </button>
              );
            })}
          </div>

          {/* Clean Inspector Bar */}
          {selectedSeat && (
            <div className="p-4 sm:p-5 rounded-2xl bg-background border border-panel-border flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="text-sm">
                <span className="font-black text-foreground tabular-nums">Seat #{selectedSeat.id}</span>
                <span className="mx-2 text-text-muted">•</span>
                <span className="font-bold text-rose-600 dark:text-rose-400">
                  {selectedSeat.studentName || "Available to allocate"}
                </span>
                {selectedSeat.shift && (
                  <span className="text-text-muted ml-2 text-xs">({selectedSeat.shift})</span>
                )}
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {selectedSeat.status === "free" && (
                  <button
                    type="button"
                    onClick={() => simulateBookSeat(selectedSeat.id)}
                    className="px-4 py-2 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition cursor-pointer"
                  >
                    + Simulate Booking
                  </button>
                )}
                {selectedSeat.status === "due" && (
                  <button
                    type="button"
                    onClick={() => simulateClearDue(selectedSeat.id)}
                    className="px-4 py-2 rounded-full bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold transition cursor-pointer"
                  >
                    ✓ Mark Fee Paid
                  </button>
                )}
                <button
                  type="button"
                  onClick={resetSimulator}
                  className="px-4 py-2 rounded-full border border-panel-border bg-card-bg hover:bg-neutral-500/8 text-text-muted hover:text-foreground text-xs font-bold transition cursor-pointer"
                >
                  Reset
                </button>
                <Link
                  href="/signup"
                  className="px-4 py-2 rounded-full bg-foreground text-background hover:opacity-90 text-xs font-bold transition"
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

      {/* 4. Wix-Style Asymmetric 12-Column Bento Feature Grid */}
      <section id="features" aria-labelledby="features-heading" className="scroll-reveal py-20 sm:py-24 px-4 md:px-8 max-w-7xl mx-auto space-y-12">
        <div className="max-w-2xl space-y-3">
          <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-rose-600 dark:text-rose-400">
            Why Libraries Switch
          </p>
          <h2
            id="features-heading"
            className="text-balance font-black tracking-[-0.03em] leading-[1.06] text-foreground"
            style={{ fontSize: "clamp(1.9rem, 3.8vw, 3rem)" }}
          >
            Engineered specifically for Indian study hubs.
          </h2>
          <p className="text-pretty text-sm sm:text-base text-text-muted leading-relaxed">
            Generic gym or hotel tools break on multi-shift desks and direct Soundbox UPI. Every workflow here matches how real reading halls operate.
          </p>
        </div>

        {/* 12-Column Editorial Bento Grid */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
          {/* Anchor Card 1: Dark Contrast Highlight (0% Fee Soundbox UPI) */}
          <div className="md:col-span-7 rounded-[28px] bg-slate-950 text-white p-7 sm:p-9 flex flex-col justify-between min-h-[260px] border border-white/10 shadow-lg">
            <div className="space-y-4">
              <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/25 text-emerald-300 text-[11px] font-extrabold uppercase tracking-wider">
                0% Commission
              </span>
              <h3 className="text-2xl sm:text-3xl font-black tracking-[-0.025em] leading-[1.12] max-w-lg">
                Direct Soundbox UPI billing. Keep 100% of every fee.
              </h3>
              <p className="text-sm text-slate-300 max-w-lg leading-relaxed">
                Skip the 2% payment gateway cut. Students pay straight into your Paytm or PhonePe bank account and the desk verifies the UTR in one tap.
              </p>
            </div>
            <div className="pt-6 flex items-center gap-6 text-xs text-slate-300">
              <span className="font-mono font-bold text-emerald-300 tabular-nums">₹0 gateway fee</span>
              <span className="font-mono font-bold text-white tabular-nums">Instant UTR log</span>
            </div>
          </div>

          {/* Anchor Card 2: Photography Card (Floor Zones) */}
          <div className="md:col-span-5 relative overflow-clip rounded-[28px] border border-panel-border min-h-[260px] flex items-end p-7 group">
            <img
              src="/images/hero-bright-campus.jpg"
              alt="Bright daytime study hall desk rows"
              loading="lazy"
              width={800}
              height={600}
              className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
            />
            <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/35 to-transparent" />
            <div className="relative z-10 text-white space-y-1.5">
              <div className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-amber-300">
                Multi-Shift Ready
              </div>
              <h3 className="text-xl font-black tracking-tight">Zero Seat Clashes</h3>
              <p className="text-xs text-slate-200 leading-relaxed">
                Assign morning, evening, or full-day shifts on the exact same desk with automatic overlap prevention.
              </p>
            </div>
          </div>

          {/* Compact Bento Row */}
          <div className="md:col-span-4 bg-card-bg border border-panel-border rounded-[24px] p-6 space-y-3 hover:border-foreground/20 transition-colors">
            <div className="w-10 h-10 rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-400 flex items-center justify-center">
              <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <rect x="3" y="3" width="7" height="7" rx="1.5" />
                <rect x="14" y="3" width="7" height="7" rx="1.5" />
                <rect x="3" y="14" width="7" height="7" rx="1.5" />
                <path d="M14 14h3v3h-3zM18 18h3v3h-3z" />
              </svg>
            </div>
            <h3 className="font-black text-base text-foreground">Door QR Self-Admission</h3>
            <p className="text-sm text-text-muted leading-relaxed">
              Print your entrance QR poster. Walk-ins pick their shift, pay UPI, and staff approves in one click.
            </p>
          </div>

          <div className="md:col-span-4 bg-card-bg border border-panel-border rounded-[24px] p-6 space-y-3 hover:border-foreground/20 transition-colors">
            <div className="w-10 h-10 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center">
              <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
              </svg>
            </div>
            <h3 className="font-black text-base text-foreground">Digital ID &amp; WhatsApp</h3>
            <p className="text-sm text-text-muted leading-relaxed">
              Issue digital passes, printable ID cards, and polite overdue renewal reminders straight to WhatsApp.
            </p>
          </div>

          <div className="md:col-span-4 bg-card-bg border border-panel-border rounded-[24px] p-6 space-y-3 hover:border-foreground/20 transition-colors">
            <div className="w-10 h-10 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <circle cx="12" cy="12" r="9" />
                <path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
              </svg>
            </div>
            <h3 className="font-black text-base text-foreground">Free Library Website</h3>
            <p className="text-sm text-text-muted leading-relaxed">
              Launch a branded subdomain site with photos, shift plans, Google Maps, and WhatsApp inquiries.
            </p>
          </div>

          {/* Bottom Split Row */}
          <div className="md:col-span-5 relative overflow-clip rounded-[28px] border border-panel-border min-h-[240px] flex items-end p-7 group">
            <img
              src="/images/hero-night-focus.jpg"
              alt="Late-night focused study hall interior"
              loading="lazy"
              width={800}
              height={600}
              className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
            />
            <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/35 to-transparent" />
            <div className="relative z-10 text-white space-y-1.5">
              <div className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-rose-300">
                24×7 Visibility
              </div>
              <h3 className="text-xl font-black tracking-tight">Keep Your Register IDs</h3>
              <p className="text-xs text-slate-200 leading-relaxed">
                Preserve physical register numbers inside a private, tenant-isolated database locker.
              </p>
            </div>
          </div>

          <div className="md:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div className="bg-card-bg border border-panel-border rounded-[24px] p-6 space-y-3 hover:border-foreground/20 transition-colors flex flex-col justify-center">
              <div className="w-10 h-10 rounded-xl bg-amber-500/12 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
                  <path d="M13.73 21a2 2 0 0 1-3.46 0" />
                </svg>
              </div>
              <h3 className="font-black text-base text-foreground">Due-Fee Alerts &amp; P&amp;L</h3>
              <p className="text-sm text-text-muted leading-relaxed">
                Track expiring seats, rent/electricity expenses, and net profit with strict Owner vs. Staff password separation.
              </p>
            </div>

            <div className="bg-card-bg border border-panel-border rounded-[24px] p-6 space-y-3 hover:border-foreground/20 transition-colors flex flex-col justify-center">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="M12 3v12m0 0-4-4m4 4 4-4" />
                  <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
                </svg>
              </div>
              <h3 className="font-black text-base text-foreground">1-Click Excel Backups</h3>
              <p className="text-sm text-text-muted leading-relaxed">
                Import existing registers in minutes and export Excel (.xlsx), CSV, or full JSON snapshots anytime—zero lock-in.
              </p>
            </div>
          </div>
        </div>

        {/* Complete Categorized Feature Directory (Every Real Module) */}
        <div className="pt-8 space-y-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-t border-panel-border pt-10">
            <div className="space-y-2 max-w-2xl">
              <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-rose-600 dark:text-rose-400">
                Complete Feature List
              </p>
              <h3
                className="text-balance font-black tracking-[-0.03em] leading-[1.08] text-foreground"
                style={{ fontSize: "clamp(1.6rem, 3.2vw, 2.35rem)" }}
              >
                Everything inside your workspace—nothing left out.
              </h3>
            </div>
            <Link
              href="/l/demo-library"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-foreground underline underline-offset-4 decoration-panel-border hover:decoration-rose-500 transition shrink-0"
            >
              <span>Test all modules in the 200-seat Live Demo</span>
              <span aria-hidden="true">↗</span>
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Pillar 1: Dashboard & Seat Control */}
            <div className="bg-card-bg border border-panel-border rounded-[28px] p-6 sm:p-8 space-y-5">
              <div className="flex items-center gap-3 pb-4 border-b border-panel-border">
                <div className="w-10 h-10 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                  <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                    <rect x="3" y="3" width="7" height="7" rx="1.5" />
                    <rect x="14" y="3" width="7" height="7" rx="1.5" />
                    <rect x="3" y="14" width="7" height="7" rx="1.5" />
                    <rect x="14" y="14" width="7" height="7" rx="1.5" />
                  </svg>
                </div>
                <div>
                  <h4 className="font-black text-base text-foreground">Dashboard &amp; Seat Control</h4>
                  <p className="text-xs text-text-muted">Built for fast front-desk operations</p>
                </div>
              </div>
              <ul className="space-y-3.5 text-sm">
                <li className="flex items-start gap-2.5">
                  <span className="mt-1 w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0" aria-hidden="true" />
                  <div>
                    <strong className="font-bold text-foreground">Well-Built Live Seat Dashboard</strong>
                    <span className="block text-xs text-text-muted mt-0.5 leading-relaxed">Color-coded live seat map for 20 to 500+ seats (Free, Full Day, Partial, Double-Shift, Overdue) with 5 size presets and fullscreen reception kiosk mode.</span>
                  </div>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="mt-1 w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0" aria-hidden="true" />
                  <div>
                    <strong className="font-bold text-foreground">Double-Shift &amp; Floor Zone Manager</strong>
                    <span className="block text-xs text-text-muted mt-0.5 leading-relaxed">Seat 2 students on one desk (Morning/Evening) with zero clashes, organize AC/Silent halls, and issue unseated Floating Passes.</span>
                  </div>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="mt-1 w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0" aria-hidden="true" />
                  <div>
                    <strong className="font-bold text-foreground">Sticky Notes &amp; Schedule Broadcasts</strong>
                    <span className="block text-xs text-text-muted mt-0.5 leading-relaxed">Keep desk handover sticky notes and send 1-click WhatsApp fee or timing change notices to students.</span>
                  </div>
                </li>
              </ul>
            </div>

            {/* Pillar 2: Members & Monthly Tracking */}
            <div className="bg-card-bg border border-panel-border rounded-[28px] p-6 sm:p-8 space-y-5">
              <div className="flex items-center gap-3 pb-4 border-b border-panel-border">
                <div className="w-10 h-10 rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                  <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                    <circle cx="9" cy="7" r="4" />
                    <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
                    <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                  </svg>
                </div>
                <div>
                  <h4 className="font-black text-base text-foreground">Members &amp; Monthly Tracking</h4>
                  <p className="text-xs text-text-muted">Know exactly who joined, stayed, or left</p>
                </div>
              </div>
              <ul className="space-y-3.5 text-sm">
                <li className="flex items-start gap-2.5">
                  <span className="mt-1 w-1.5 h-1.5 rounded-full bg-sky-500 shrink-0" aria-hidden="true" />
                  <div>
                    <strong className="font-bold text-foreground">Complete Members List &amp; Profiles</strong>
                    <span className="block text-xs text-text-muted mt-0.5 leading-relaxed">Instant search by Student ID, name, or 10-digit phone with complete seat history, Aadhaar field, and receipt archive.</span>
                  </div>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="mt-1 w-1.5 h-1.5 rounded-full bg-sky-500 shrink-0" aria-hidden="true" />
                  <div>
                    <strong className="font-bold text-foreground">Joined This Month Report</strong>
                    <span className="block text-xs text-text-muted mt-0.5 leading-relaxed">Dedicated tab tracking every new admission in the current calendar month, ready for 1-click Excel/CSV export.</span>
                  </div>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="mt-1 w-1.5 h-1.5 rounded-full bg-sky-500 shrink-0" aria-hidden="true" />
                  <div>
                    <strong className="font-bold text-foreground">Left This Month &amp; Churn Tracking</strong>
                    <span className="block text-xs text-text-muted mt-0.5 leading-relaxed">See every student who vacated or left this month so you can measure retention and win them back.</span>
                  </div>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="mt-1 w-1.5 h-1.5 rounded-full bg-sky-500 shrink-0" aria-hidden="true" />
                  <div>
                    <strong className="font-bold text-foreground">Family Phone Sharing &amp; Register IDs</strong>
                    <span className="block text-xs text-text-muted mt-0.5 leading-relaxed">Siblings sharing one phone get separate Student IDs, and you keep your exact physical register numbers with clash checks.</span>
                  </div>
                </li>
              </ul>
            </div>

            {/* Pillar 3: Money, Fee Collection & Receipts */}
            <div className="bg-card-bg border border-panel-border rounded-[28px] p-6 sm:p-8 space-y-5">
              <div className="flex items-center gap-3 pb-4 border-b border-panel-border">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                    <path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
                  </svg>
                </div>
                <div>
                  <h4 className="font-black text-base text-foreground">Money, Fees &amp; Receipts</h4>
                  <p className="text-xs text-text-muted">Track every rupee in and out—at 0% fee</p>
                </div>
              </div>
              <ul className="space-y-3.5 text-sm">
                <li className="flex items-start gap-2.5">
                  <span className="mt-1 w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" aria-hidden="true" />
                  <div>
                    <strong className="font-bold text-foreground">Daily Fee Collection Ledger</strong>
                    <span className="block text-xs text-text-muted mt-0.5 leading-relaxed">Date-filtered Cash vs. Soundbox UPI totals with summary rows, edit/vacate controls, and CA-ready CSV downloads.</span>
                  </div>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="mt-1 w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" aria-hidden="true" />
                  <div>
                    <strong className="font-bold text-foreground">Overdue &amp; Late-Fee Tracking</strong>
                    <span className="block text-xs text-text-muted mt-0.5 leading-relaxed">Auto-flags expired seats on the map and groups overdue students into 3 urgency tiers (1–3d grace, 4–7d urgent, 7+d critical) with pending rupee totals.</span>
                  </div>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="mt-1 w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" aria-hidden="true" />
                  <div>
                    <strong className="font-bold text-foreground">Fee Receipts, Dynamic UPI QR &amp; ID Cards</strong>
                    <span className="block text-xs text-text-muted mt-0.5 leading-relaxed">Generate printable tax/fee receipts, digital student passes with self-renewal QR, and pre-filled 0% Soundbox UPI QR codes.</span>
                  </div>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="mt-1 w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" aria-hidden="true" />
                  <div>
                    <strong className="font-bold text-foreground">Money Management, Expenses &amp; Net Profit</strong>
                    <span className="block text-xs text-text-muted mt-0.5 leading-relaxed">Log rent, electricity, Wi-Fi, water, staff salary, repairs &amp; misc costs with 1-click presets to see real net in-hand profit and margin %.</span>
                  </div>
                </li>
              </ul>
            </div>

            {/* Pillar 4: Staff, Reminders, Branding & Growth */}
            <div className="bg-card-bg border border-panel-border rounded-[28px] p-6 sm:p-8 space-y-5">
              <div className="flex items-center gap-3 pb-4 border-b border-panel-border">
                <div className="w-10 h-10 rounded-xl bg-amber-500/12 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                  <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                    <path d="m9 12 2 2 4-4" />
                  </svg>
                </div>
                <div>
                  <h4 className="font-black text-base text-foreground">Staff, Reminders &amp; Growth Tools</h4>
                  <p className="text-xs text-text-muted">Security, automation &amp; branded presence</p>
                </div>
              </div>
              <ul className="space-y-3.5 text-sm">
                <li className="flex items-start gap-2.5">
                  <span className="mt-1 w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" aria-hidden="true" />
                  <div>
                    <strong className="font-bold text-foreground">Staff vs. Owner Roles &amp; Audit Logs</strong>
                    <span className="block text-xs text-text-muted mt-0.5 leading-relaxed">Separate staff &amp; owner passcodes (plus Google sign-in for owners). Profits &amp; settings stay locked, and every edit or vacate is recorded in Audit Logs.</span>
                  </div>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="mt-1 w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" aria-hidden="true" />
                  <div>
                    <strong className="font-bold text-foreground">WhatsApp Reminders &amp; Batch Queue</strong>
                    <span className="block text-xs text-text-muted mt-0.5 leading-relaxed">Send unlimited ₹0 renewal reminders straight from your own WhatsApp number with pre-filled fee amounts and digital pass links.</span>
                  </div>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="mt-1 w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" aria-hidden="true" />
                  <div>
                    <strong className="font-bold text-foreground">Door QR Self-Admission &amp; Audio Chime</strong>
                    <span className="block text-xs text-text-muted mt-0.5 leading-relaxed">Walk-in students scan, pick a shift, and submit their UPI UTR. Your desk hears an alert chime and approves with one click.</span>
                  </div>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="mt-1 w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" aria-hidden="true" />
                  <div>
                    <strong className="font-bold text-foreground">Print Studio, Website &amp; Excel Backups</strong>
                    <span className="block text-xs text-text-muted mt-0.5 leading-relaxed">Branded <code className="font-mono text-[11px]">*.karopadhai.com</code> website, printable A4 door posters, counter tent cards, Wi-Fi QR stickers, rules posters, bulk register import &amp; JSON/CSV backups.</span>
                  </div>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="mt-1 w-1.5 h-1.5 rounded-full bg-indigo-500 shrink-0" aria-hidden="true" />
                  <div>
                    <strong className="font-bold text-foreground">Free AI Study Hub for Students</strong>
                    <span className="block text-xs text-text-muted mt-0.5 leading-relaxed">Every member gets an AI Study Hub inside <code className="font-mono text-[11px]">/student</code> with UPSC, SSC, NEET, JEE &amp; CA practice quizzes, AI doubt solver, focus timer, study streaks &amp; library leaderboard.</span>
                  </div>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* 5. Clean Editorial 3-Step Timeline */}
      <section id="how-it-works" className="py-20 px-4 md:px-8 border-y border-panel-border bg-card-bg/50">
        <div className="max-w-6xl mx-auto space-y-12">
          <div className="max-w-xl space-y-2">
            <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-rose-600 dark:text-rose-400">
              Effortless Setup
            </p>
            <h2
              className="text-balance font-black tracking-[-0.03em] leading-[1.08] text-foreground"
              style={{ fontSize: "clamp(1.75rem, 3.4vw, 2.5rem)" }}
            >
              From signup to live desk in 3 minutes.
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 md:gap-10">
            <div className="space-y-3 border-t-2 border-foreground pt-6">
              <div className="font-mono text-xs font-black text-rose-600 dark:text-rose-400">01</div>
              <h3 className="font-black text-lg text-foreground tracking-tight">Register in 60 seconds</h3>
              <p className="text-sm text-text-muted leading-relaxed">
                Set your total seat count, custom URL slug, and shift hours (Morning, Evening, Full Day).
              </p>
            </div>

            <div className="space-y-3 border-t-2 border-panel-border pt-6">
              <div className="font-mono text-xs font-black text-rose-600 dark:text-rose-400">02</div>
              <h3 className="font-black text-lg text-foreground tracking-tight">Print your door poster</h3>
              <p className="text-sm text-text-muted leading-relaxed">
                Generate a crisp A4 QR poster from Owner Settings and place it right on your entrance glass.
              </p>
            </div>

            <div className="space-y-3 border-t-2 border-panel-border pt-6">
              <div className="font-mono text-xs font-black text-rose-600 dark:text-rose-400">03</div>
              <h3 className="font-black text-lg text-foreground tracking-tight">Watch seats fill up</h3>
              <p className="text-sm text-text-muted leading-relaxed">
                Students scan, pay straight to your Soundbox, and your desk approves admissions in one tap.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 5b. City-wise Public Library Directory */}
      <LibraryDirectorySection />

      {/* 6. Transparent Pricing with Subgrid Alignment */}
      <section id="pricing" aria-labelledby="pricing-heading" className="py-20 sm:py-24 px-4 md:px-8 max-w-6xl mx-auto space-y-14">
        <div className="text-center space-y-3 max-w-xl mx-auto">
          <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-rose-600 dark:text-rose-400">
            Simple Pricing
          </p>
          <h2
            id="pricing-heading"
            className="text-balance font-black tracking-[-0.03em] leading-[1.08] text-foreground"
            style={{ fontSize: "clamp(1.85rem, 3.8vw, 2.85rem)" }}
          >
            Costs less than one student fee.
          </h2>
          <p className="text-sm text-text-muted">
            Every plan starts with a 21-day free trial. No credit card needed.
          </p>
        </div>

        {/* Subgrid-aligned 3-Column Pricing Cards */}
        <div className="pricing-card-grid grid grid-cols-1 md:grid-cols-3 gap-6 max-w-5xl mx-auto">
          {/* Starter */}
          <div className="pricing-subgrid bg-card-bg border border-panel-border rounded-[28px] p-7 gap-y-6 shadow-xs">
            <div>
              <h3 className="font-black text-lg text-foreground">Starter Library</h3>
              <p className="text-xs text-text-muted mt-1">100 seats or below • Full desk &amp; portal.</p>
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-4xl font-black font-mono tabular-nums tracking-tight">₹299</span>
              <span className="text-xs text-text-muted font-semibold">/ month</span>
            </div>
            <ul className="space-y-3 text-sm text-foreground/90 font-medium">
              <li className="flex items-center gap-2.5"><span className="text-emerald-600 dark:text-emerald-400 font-black">✓</span> Up to 100 study seats</li>
              <li className="flex items-center gap-2.5"><span className="text-emerald-600 dark:text-emerald-400 font-black">✓</span> Public website + subdomain</li>
              <li className="flex items-center gap-2.5"><span className="text-emerald-600 dark:text-emerald-400 font-black">✓</span> Door QR &amp; fee verification</li>
              <li className="flex items-center gap-2.5"><span className="text-emerald-600 dark:text-emerald-400 font-black">✓</span> WhatsApp alerts &amp; ID cards</li>
            </ul>
            <Link
              href="/signup"
              className="w-full py-3.5 rounded-full border border-panel-border bg-background hover:border-foreground/30 text-xs font-bold transition text-center self-end"
            >
              Start 21-Day Free Trial →
            </Link>
          </div>

          {/* Standard Pro */}
          <div className="pricing-subgrid bg-slate-950 text-white border-2 border-rose-500/70 rounded-[28px] p-7 gap-y-6 shadow-xl relative">
            <div>
              <span className="inline-block mb-2 px-2.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-black uppercase tracking-wider">
                Standard Plan
              </span>
              <h3 className="font-black text-lg text-white">Standard Pro</h3>
              <p className="text-xs text-slate-300 mt-1">Unlimited seats for any study library.</p>
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-4xl font-black font-mono tabular-nums tracking-tight text-white">₹599</span>
              <span className="text-xs text-slate-300 font-semibold">/ month flat</span>
            </div>
            <ul className="space-y-3 text-sm text-slate-100 font-medium">
              <li className="flex items-center gap-2.5"><span className="text-emerald-400 font-black">✓</span> Unlimited seats (100 to 500+)</li>
              <li className="flex items-center gap-2.5"><span className="text-emerald-400 font-black">✓</span> Custom branded domain support</li>
              <li className="flex items-center gap-2.5"><span className="text-emerald-400 font-black">✓</span> Owner &amp; staff audit logs + P&amp;L</li>
              <li className="flex items-center gap-2.5"><span className="text-emerald-400 font-black">✓</span> Priority onboarding &amp; backups</li>
            </ul>
            <Link
              href="/signup"
              className="w-full py-3.5 rounded-full bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs shadow-lg shadow-rose-600/25 transition active:scale-[0.98] text-center self-end"
            >
              Start 21-Day Free Trial →
            </Link>
          </div>

          {/* Multi-Branch */}
          <div className="pricing-subgrid bg-card-bg border border-emerald-500/35 rounded-[28px] p-7 gap-y-6 shadow-xs">
            <div>
              <span className="inline-block mb-2 px-2.5 py-0.5 rounded-full bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 text-[10px] font-black uppercase tracking-wider">
                50% Off Add-On
              </span>
              <h3 className="font-black text-lg text-foreground">Multi-Branch</h3>
              <p className="text-xs text-text-muted mt-1">For 2nd, 3rd+ branches of one owner.</p>
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-4xl font-black font-mono tabular-nums tracking-tight">+₹299</span>
              <span className="text-xs text-text-muted font-semibold">/ branch / mo</span>
            </div>
            <ul className="space-y-3 text-sm text-foreground/90 font-medium">
              <li className="flex items-center gap-2.5"><span className="text-emerald-600 dark:text-emerald-400 font-black">✓</span> Isolated desk, seats &amp; staff</li>
              <li className="flex items-center gap-2.5"><span className="text-emerald-600 dark:text-emerald-400 font-black">✓</span> Dedicated subdomain &amp; site</li>
              <li className="flex items-center gap-2.5"><span className="text-emerald-600 dark:text-emerald-400 font-black">✓</span> Independent UPI &amp; ledger</li>
              <li className="flex items-center gap-2.5"><span className="text-emerald-600 dark:text-emerald-400 font-black">✓</span> 21-day free trial included</li>
            </ul>
            <Link
              href="/signup"
              className="w-full py-3.5 rounded-full border border-emerald-500/35 bg-emerald-500/10 hover:bg-emerald-500/18 text-emerald-700 dark:text-emerald-300 text-xs font-bold transition text-center self-end"
            >
              Add Branch Free →
            </Link>
          </div>
        </div>

        {/* Interactive UPI Savings Calculator */}
        <SavingsCalculatorSection />

        {/* Sleek PWA App Strip */}
        <div className="bg-card-bg border border-panel-border rounded-[28px] p-6 sm:p-8 max-w-5xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-6">
          <div className="space-y-1.5 text-center sm:text-left">
            <div className="flex items-center justify-center sm:justify-start gap-2.5 flex-wrap">
              <h3 className="font-black text-lg text-foreground tracking-tight">
                Install KaroPadhai App (PWA)
              </h3>
              <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-emerald-500/12 text-emerald-700 dark:text-emerald-300">
                Free • &lt;2MB
              </span>
            </div>
            <p className="text-sm text-text-muted max-w-lg">
              Add straight to Android, iPhone, or desktop for instant full-screen reception desk access.
            </p>
          </div>
          <button
            type="button"
            onClick={triggerPWAInstall}
            className="w-full sm:w-auto px-6 py-3.5 rounded-full bg-foreground text-background hover:opacity-90 font-bold text-xs transition active:scale-95 cursor-pointer shrink-0"
          >
            Install App
          </button>
        </div>
      </section>

      {/* 6b. Native Accessible FAQ Accordion */}
      <FaqSection />

      {/* 6c. Final High-Contrast Editorial Conversion Block */}
      <section className="px-4 md:px-8 pb-20 max-w-6xl mx-auto">
        <div className="relative overflow-clip rounded-[36px] bg-slate-950 text-white px-6 py-14 sm:p-16 text-center space-y-6 border border-white/10 shadow-2xl">
          <div
            aria-hidden="true"
            className="absolute -top-24 left-1/2 -translate-x-1/2 w-[560px] h-[260px] rounded-full bg-rose-600/25 blur-3xl pointer-events-none"
          />
          <div className="relative z-10 space-y-5 max-w-2xl mx-auto">
            <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-amber-300">
              21-Day Free Trial • No Card Required
            </p>
            <h2
              className="text-balance font-black tracking-[-0.035em] leading-[1.04]"
              style={{ fontSize: "clamp(2rem, 4.4vw, 3.5rem)" }}
            >
              Ready to retire your paper registers?
            </h2>
            <p className="text-pretty text-sm sm:text-base text-slate-300 leading-relaxed">
              Launch your library workspace in 3 minutes, test every feature free for 21 days, and keep 100% of your student fees.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
              <Link
                href="/signup"
                className="w-full sm:w-auto px-8 py-4 rounded-full bg-white text-slate-950 hover:bg-slate-100 font-bold text-sm transition active:scale-[0.98]"
              >
                Start Free Trial →
              </Link>
              <Link
                href="/l/demo-library"
                className="w-full sm:w-auto px-7 py-4 rounded-full border border-white/25 bg-white/8 hover:bg-white/15 text-white font-bold text-sm transition"
              >
                Explore Live Demo ↗
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 7. Clean 4-Column Editorial Footer */}
      <footer className="border-t border-panel-border bg-card-bg/40 py-14 px-4 md:px-8 text-xs text-text-muted">
        <div className="max-w-7xl mx-auto space-y-10">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
            <div className="space-y-3">
              <div className="flex items-center gap-2.5">
                <img
                  src="/libraryos-logo.png"
                  alt="KaroPadhai"
                  loading="lazy"
                  width={32}
                  height={32}
                  className="w-8 h-8 rounded-xl object-contain bg-white p-0.5 border border-panel-border"
                />
                <span className="font-black text-sm text-foreground tracking-[0.1em]">
                  KARO<span className="text-rose-600 dark:text-rose-400">PADHAI</span>
                </span>
              </div>
              <p className="text-xs text-text-muted leading-relaxed max-w-xs">
                The operating system for Indian self-study libraries—seats, shifts, Soundbox UPI billing, QR admissions, and digital passes.
              </p>
              <div className="flex items-center gap-2 pt-1">
                <ThemeToggle />
                <button
                  type="button"
                  onClick={triggerPWAInstall}
                  className="px-3.5 py-1.5 rounded-full border border-panel-border bg-background hover:border-foreground/25 text-foreground text-xs font-bold transition cursor-pointer"
                >
                  Install App
                </button>
              </div>
              <div className="pt-2">
                <SocialIconsRow
                  links={{
                    ...HOME_SOCIAL_LINKS,
                    whatsapp: demoWaUrl,
                  }}
                  size="sm"
                />
              </div>
            </div>

            <div className="space-y-3">
              <h4 className="font-black text-foreground uppercase tracking-[0.14em] text-[10px]">Product</h4>
              <ul className="space-y-2.5">
                <li><Link href="/library-management-app" className="hover:text-foreground transition">Indian Library App</Link></li>
                <li><Link href="/features" className="hover:text-foreground transition">All Features</Link></li>
                <li><a href="#interactive-demo" className="hover:text-foreground transition">Seat Matrix Simulator</a></li>
                <li><a href="#showcase" className="hover:text-foreground transition">Product Tour</a></li>
                <li><Link href="/libraries" className="hover:text-foreground transition">Libraries Near Me</Link></li>
                <li><Link href="/libraries/dehradun" className="hover:text-foreground transition">Libraries in Dehradun</Link></li>
                <li><Link href="/student" className="hover:text-foreground transition font-bold text-foreground">Student Portal Login</Link></li>
                <li><Link href="/l/demo-library" className="hover:text-foreground transition text-rose-600 dark:text-rose-400 font-bold">Live Demo Desk</Link></li>
              </ul>
            </div>

            <div className="space-y-3">
              <h4 className="font-black text-foreground uppercase tracking-[0.14em] text-[10px]">For Owners</h4>
              <ul className="space-y-2.5">
                <li><Link href="/signup" className="hover:text-foreground transition">Start 21-Day Free Trial</Link></li>
                <li><Link href="/login" className="hover:text-foreground transition">Client Sign In</Link></li>
                <li><Link href="/partners" className="hover:text-foreground transition font-bold text-rose-600 dark:text-rose-400">Partner Programme (Earn Monthly)</Link></li>
                <li><a href="#pricing" className="hover:text-foreground transition">Pricing &amp; UPI Calculator</a></li>
                <li><a href="#faq" className="hover:text-foreground transition">FAQ</a></li>
              </ul>
            </div>

            <div className="space-y-3">
              <h4 className="font-black text-foreground uppercase tracking-[0.14em] text-[10px]">Support &amp; Legal</h4>
              <ul className="space-y-2.5">
                <li><Link href="/contact" className="hover:text-foreground transition">Contact &amp; Onboarding</Link></li>
                <li><a href={`mailto:${SUPPORT_EMAIL}`} className="hover:text-foreground transition font-mono">{SUPPORT_EMAIL}</a></li>
                <li><Link href="/terms" className="hover:text-foreground transition">Terms of Service</Link></li>
                <li><Link href="/privacy" className="hover:text-foreground transition">Privacy Policy</Link></li>
                <li><Link href="/refund" className="hover:text-foreground transition">Refund Policy</Link></li>
              </ul>
            </div>
          </div>

          <div className="pt-6 border-t border-panel-border flex flex-col sm:flex-row items-center justify-between gap-3 text-[11px]">
            <span>© {new Date().getFullYear()} KaroPadhai • karopadhai.com</span>
            <span className="text-text-muted">Per-Library Isolated Data • 0% UPI Gateway Fee</span>
          </div>
        </div>
      </footer>

      <HomeFloatingAiGuide />
    </div>
  );
}
