"use client";

import { useState } from "react";
import {
  ArrowRight,
  Bell,
  BellRing,
  BookOpen,
  Calculator,
  Clock,
  GraduationCap,
  Layers,
  Microscope,
  PlayCircle,
  Sparkles,
} from "lucide-react";

interface UpcomingCourse {
  id: string;
  exam: "UPSC" | "SSC & Banking" | "NEET" | "JEE" | "CA";
  title: string;
  subtitle: string;
  modules: string;
  tag: string;
  headerGradient: string;
  badgeColor: string;
  icon: "upsc" | "ssc" | "neet" | "jee" | "ca";
}

const UPCOMING_COURSES: UpcomingCourse[] = [
  {
    id: "upsc-prelims-gs",
    exam: "UPSC",
    title: "UPSC Prelims GS & CSAT Power Batch",
    subtitle: "High-yield Polity, Economy, Modern History, Environment & PYQ elimination drills.",
    modules: "42 Modules • AI Mock Drills",
    tag: "Most Requested",
    headerGradient: "from-blue-600 via-indigo-600 to-violet-700",
    badgeColor: "text-blue-600 dark:text-blue-400",
    icon: "upsc",
  },
  {
    id: "ssc-cgl-quant",
    exam: "SSC & Banking",
    title: "SSC CGL & Banking Speed Quant + Reasoning",
    subtitle: "Shortcut formulas, DI sets, and timed sectional speed tests built for Tier-1 & Tier-2.",
    modules: "36 Modules • Speed Tests",
    tag: "Speed Track",
    headerGradient: "from-emerald-600 via-teal-600 to-cyan-700",
    badgeColor: "text-emerald-600 dark:text-emerald-400",
    icon: "ssc",
  },
  {
    id: "neet-ncert-bio",
    exam: "NEET",
    title: "NEET NCERT Line-by-Line Biology & Chemistry",
    subtitle: "Every NCERT diagram, exception, and assertion-reason trap turned into rapid flashcards.",
    modules: "48 Modules • NCERT Mastery",
    tag: "NCERT Focus",
    headerGradient: "from-rose-600 via-pink-600 to-fuchsia-700",
    badgeColor: "text-rose-600 dark:text-rose-400",
    icon: "neet",
  },
  {
    id: "jee-physics-math",
    exam: "JEE",
    title: "JEE Main & Advanced Mechanics + Calculus",
    subtitle: "Visual problem breakdowns, multi-concept PYQs, and step-by-step AI hint mode.",
    modules: "40 Modules • Problem Labs",
    tag: "Rank Booster",
    headerGradient: "from-amber-500 via-orange-600 to-red-600",
    badgeColor: "text-amber-600 dark:text-amber-400",
    icon: "jee",
  },
  {
    id: "ca-foundation-law",
    exam: "CA",
    title: "CA Foundation Accounting, Law & Economics",
    subtitle: "Case-study practice, section-wise revision sheets, and ICAI pattern mock papers.",
    modules: "30 Modules • Case Studies",
    tag: "ICAI Pattern",
    headerGradient: "from-indigo-600 via-purple-600 to-slate-800",
    badgeColor: "text-indigo-600 dark:text-indigo-400",
    icon: "ca",
  },
  {
    id: "current-affairs-daily",
    exam: "UPSC",
    title: "Daily Current Affairs & PIB 5-Min Capsules",
    subtitle: "Crisp daily news digests mapped to GS papers with instant 5-question recall quizzes.",
    modules: "Daily • 5-Min Capsules",
    tag: "Daily Habit",
    headerGradient: "from-sky-500 via-blue-600 to-indigo-700",
    badgeColor: "text-sky-600 dark:text-sky-400",
    icon: "upsc",
  },
];

function CourseIcon({ kind }: { kind: UpcomingCourse["icon"] }) {
  if (kind === "upsc") return <GraduationCap className="w-6 h-6 text-white" />;
  if (kind === "ssc") return <Calculator className="w-6 h-6 text-white" />;
  if (kind === "neet") return <Microscope className="w-6 h-6 text-white" />;
  if (kind === "jee") return <Layers className="w-6 h-6 text-white" />;
  return <BookOpen className="w-6 h-6 text-white" />;
}

export default function UpcomingCoursesSection({
  slug,
  studentId,
  onStartQuiz,
}: {
  slug: string;
  studentId: number;
  onStartQuiz?: (examHint: string) => void;
}) {
  const storageKey = `karopadhai_course_waitlist_${slug}_${studentId}`;
  const [filter, setFilter] = useState<string>("All");
  const [waitlist, setWaitlist] = useState<string[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      const raw = localStorage.getItem(storageKey);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  const toggleWaitlist = (courseId: string) => {
    setWaitlist((prev) => {
      const next = prev.includes(courseId)
        ? prev.filter((id) => id !== courseId)
        : [...prev, courseId];
      if (typeof window !== "undefined") {
        try {
          localStorage.setItem(storageKey, JSON.stringify(next));
        } catch {
          // ignore
        }
      }
      return next;
    });
  };

  const categories = ["All", "UPSC", "SSC & Banking", "NEET", "JEE", "CA"];
  const visibleCourses =
    filter === "All"
      ? UPCOMING_COURSES
      : UPCOMING_COURSES.filter((c) => c.exam === filter);

  return (
    <section className="space-y-6">
      {/* Cinematic Image-Backed Courses Hero Banner */}
      <div className="relative overflow-hidden rounded-[32px] border border-white/10 shadow-xl min-h-[240px] flex items-end">
        <img
          src="/images/courses-hero-bg.jpg"
          alt="KaroPadhai Upcoming Competitive Exam Courses"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-slate-950/92 via-slate-950/75 to-slate-950/35" />

        <div className="relative z-10 p-6 sm:p-9 max-w-3xl space-y-3 text-white">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/12 backdrop-blur-md border border-white/20 text-amber-300 text-[11px] font-bold">
            <Sparkles className="w-3.5 h-3.5" />
            <span>A Lot of Structured Courses Launching Soon</span>
          </div>
          <h3 className="text-2xl sm:text-3xl font-black tracking-tight leading-tight">
            Structured Exam Courses Are Coming Soon for You
          </h3>
          <p className="text-xs sm:text-sm text-slate-200 leading-relaxed max-w-2xl">
            We&apos;re preparing complete, distraction-free batches for UPSC, SSC, NEET, JEE &amp; CA—tailored for serious self-study students. Tap <strong className="text-white">Notify Me</strong> on your target courses to get early-bird access!
          </p>
        </div>
      </div>

      {/* Filter Pills */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setFilter(cat)}
              className={`px-4 py-2 rounded-full text-xs font-bold border transition cursor-pointer ${
                filter === cat
                  ? "bg-[#1a73e8] text-white border-[#1a73e8] shadow-sm"
                  : "bg-card-bg text-text-muted border-panel-border hover:text-foreground"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
        {waitlist.length > 0 && (
          <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
            ✓ {waitlist.length} course{waitlist.length > 1 ? "s" : ""} on your waitlist
          </span>
        )}
      </div>

      {/* PW / Adobe-style Course Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {visibleCourses.map((course) => {
          const isSaved = waitlist.includes(course.id);
          return (
            <article
              key={course.id}
              className="group bg-card-bg border border-panel-border rounded-[28px] overflow-hidden shadow-sm hover:shadow-xl hover:-translate-y-0.5 transition-all duration-200 flex flex-col justify-between"
            >
              <div>
                {/* Rich Visual Gradient Cover */}
                <div className={`relative h-28 bg-gradient-to-br ${course.headerGradient} p-5 flex items-start justify-between`}>
                  <div className="w-11 h-11 rounded-2xl bg-white/18 backdrop-blur-md border border-white/25 flex items-center justify-center">
                    <CourseIcon kind={course.icon} />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-1 rounded-full bg-black/25 backdrop-blur-md text-white border border-white/20">
                      {course.tag}
                    </span>
                  </div>
                  <div className="absolute bottom-3 left-5 right-5 flex items-center justify-between text-[11px] text-white/90 font-semibold">
                    <span className="inline-flex items-center gap-1">
                      <PlayCircle className="w-3.5 h-3.5" />
                      {course.modules}
                    </span>
                    <span className="inline-flex items-center gap-1 opacity-90">
                      <Clock className="w-3 h-3" />
                      Soon
                    </span>
                  </div>
                </div>

                {/* Card Body */}
                <div className="p-5 space-y-2">
                  <div className={`text-[11px] font-extrabold uppercase tracking-wider ${course.badgeColor}`}>
                    {course.exam}
                  </div>
                  <h4 className="text-base font-black text-foreground leading-snug">
                    {course.title}
                  </h4>
                  <p className="text-xs text-text-muted leading-relaxed">
                    {course.subtitle}
                  </p>
                </div>
              </div>

              {/* Card Actions */}
              <div className="px-5 pb-5 pt-2 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => toggleWaitlist(course.id)}
                  className={`flex-1 py-2.5 px-3.5 rounded-full text-xs font-bold border transition flex items-center justify-center gap-1.5 cursor-pointer ${
                    isSaved
                      ? "bg-emerald-500/12 border-emerald-500/35 text-emerald-700 dark:text-emerald-300"
                      : "bg-input-bg border-panel-border text-foreground hover:border-[#1a73e8]/50"
                  }`}
                >
                  {isSaved ? (
                    <>
                      <BellRing className="w-3.5 h-3.5" />
                      <span>Waitlisted</span>
                    </>
                  ) : (
                    <>
                      <Bell className="w-3.5 h-3.5" />
                      <span>Notify Me</span>
                    </>
                  )}
                </button>
                {onStartQuiz && (
                  <button
                    type="button"
                    onClick={() => onStartQuiz(course.exam)}
                    className="py-2.5 px-3.5 rounded-full bg-[#1a73e8] hover:bg-[#1557b0] text-white text-xs font-bold transition cursor-pointer inline-flex items-center gap-1 shrink-0"
                  >
                    <span>Practice</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
