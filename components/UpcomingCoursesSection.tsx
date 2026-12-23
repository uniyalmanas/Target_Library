"use client";

import { useState } from "react";
import {
  Bell,
  BellRing,
  BookOpen,
  Calculator,
  Clock,
  GraduationCap,
  Layers,
  Microscope,
  Sparkles,
} from "lucide-react";

interface UpcomingCourse {
  id: string;
  exam: "UPSC" | "SSC & Banking" | "NEET" | "JEE" | "CA";
  title: string;
  subtitle: string;
  modules: string;
  accentBg: string;
  accentText: string;
  icon: "upsc" | "ssc" | "neet" | "jee" | "ca";
}

const UPCOMING_COURSES: UpcomingCourse[] = [
  {
    id: "upsc-prelims-gs",
    exam: "UPSC",
    title: "UPSC Prelims GS & CSAT Power Batch",
    subtitle: "High-yield Polity, Economy, Modern History, Environment & PYQ elimination drills.",
    modules: "42 Modules • AI Mock Drills",
    accentBg: "bg-blue-500/12 border-blue-500/25",
    accentText: "text-blue-700 dark:text-blue-300",
    icon: "upsc",
  },
  {
    id: "ssc-cgl-quant",
    exam: "SSC & Banking",
    title: "SSC CGL & Banking Speed Quant + Reasoning",
    subtitle: "Shortcut formulas, DI sets, and timed sectional speed tests built for Tier-1 & Tier-2.",
    modules: "36 Modules • Speed Tests",
    accentBg: "bg-emerald-500/12 border-emerald-500/25",
    accentText: "text-emerald-700 dark:text-emerald-300",
    icon: "ssc",
  },
  {
    id: "neet-ncert-bio",
    exam: "NEET",
    title: "NEET NCERT Line-by-Line Biology & Chemistry",
    subtitle: "Every NCERT diagram, exception, and assertion-reason trap turned into rapid flashcards.",
    modules: "48 Modules • NCERT Mastery",
    accentBg: "bg-rose-500/12 border-rose-500/25",
    accentText: "text-rose-700 dark:text-rose-300",
    icon: "neet",
  },
  {
    id: "jee-physics-math",
    exam: "JEE",
    title: "JEE Main & Advanced Mechanics + Calculus",
    subtitle: "Visual problem breakdowns, multi-concept PYQs, and step-by-step AI hint mode.",
    modules: "40 Modules • Problem Labs",
    accentBg: "bg-amber-500/12 border-amber-500/25",
    accentText: "text-amber-700 dark:text-amber-300",
    icon: "jee",
  },
  {
    id: "ca-foundation-law",
    exam: "CA",
    title: "CA Foundation Accounting, Law & Economics",
    subtitle: "Case-study practice, section-wise revision sheets, and ICAI pattern mock papers.",
    modules: "30 Modules • Case Studies",
    accentBg: "bg-indigo-500/12 border-indigo-500/25",
    accentText: "text-indigo-700 dark:text-indigo-300",
    icon: "ca",
  },
  {
    id: "current-affairs-daily",
    exam: "UPSC",
    title: "Daily Current Affairs & PIB 5-Min Capsules",
    subtitle: "Crisp daily news digests mapped to GS papers with instant 5-question recall quizzes.",
    modules: "Daily • 5-Min Capsules",
    accentBg: "bg-sky-500/12 border-sky-500/25",
    accentText: "text-sky-700 dark:text-sky-300",
    icon: "upsc",
  },
];

function CourseIcon({ kind }: { kind: UpcomingCourse["icon"] }) {
  if (kind === "upsc") return <GraduationCap className="w-5 h-5" />;
  if (kind === "ssc") return <Calculator className="w-5 h-5" />;
  if (kind === "neet") return <Microscope className="w-5 h-5" />;
  if (kind === "jee") return <Layers className="w-5 h-5" />;
  return <BookOpen className="w-5 h-5" />;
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
    <section className="space-y-5">
      {/* Announcement Banner */}
      <div className="rounded-3xl bg-gradient-to-br from-[#1a73e8]/10 via-card-bg to-emerald-500/10 border border-panel-border p-6 sm:p-7 space-y-3">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#1a73e8]/12 text-[#1a73e8] dark:text-blue-300 text-[11px] font-bold">
          <Sparkles className="w-3.5 h-3.5" />
          <span>New Courses Launching Soon</span>
        </div>
        <h3 className="text-xl sm:text-2xl font-black tracking-tight text-foreground">
          Full Competitive Exam Courses Are Coming for You
        </h3>
        <p className="text-xs sm:text-sm text-text-muted leading-relaxed max-w-2xl">
          We are building structured video &amp; AI-guided courses across UPSC, SSC, NEET, JEE, and CA—designed specifically for students studying from KaroPadhai libraries. Tap <strong className="text-foreground">Notify Me</strong> on any course below to get early access!
        </p>
      </div>

      {/* Filter Pills */}
      <div className="flex flex-wrap items-center gap-2">
        {categories.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setFilter(cat)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition cursor-pointer ${
              filter === cat
                ? "bg-[#1a73e8] text-white border-[#1a73e8] shadow-xs"
                : "bg-card-bg text-text-muted border-panel-border hover:text-foreground"
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Course Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {visibleCourses.map((course) => {
          const isSaved = waitlist.includes(course.id);
          return (
            <article
              key={course.id}
              className="bg-card-bg border border-panel-border rounded-3xl p-5 shadow-sm flex flex-col justify-between gap-4 hover:border-[#1a73e8]/40 transition"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className={`w-10 h-10 rounded-2xl border flex items-center justify-center ${course.accentBg} ${course.accentText}`}>
                    <CourseIcon kind={course.icon} />
                  </div>
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-input-bg border border-panel-border text-text-muted">
                    <Clock className="w-3 h-3" />
                    Coming Soon
                  </span>
                </div>

                <div>
                  <div className="text-[11px] font-bold text-[#1a73e8] dark:text-blue-400">
                    {course.exam} • {course.modules}
                  </div>
                  <h4 className="text-base font-black text-foreground mt-0.5 leading-snug">
                    {course.title}
                  </h4>
                  <p className="text-xs text-text-muted mt-1.5 leading-relaxed">
                    {course.subtitle}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-3 border-t border-panel-border">
                <button
                  type="button"
                  onClick={() => toggleWaitlist(course.id)}
                  className={`flex-1 py-2 px-3.5 rounded-full text-xs font-bold border transition flex items-center justify-center gap-1.5 cursor-pointer ${
                    isSaved
                      ? "bg-emerald-500/12 border-emerald-500/35 text-emerald-700 dark:text-emerald-300"
                      : "bg-input-bg border-panel-border text-foreground hover:border-[#1a73e8]/50"
                  }`}
                >
                  {isSaved ? (
                    <>
                      <BellRing className="w-3.5 h-3.5" />
                      <span>On Your Waitlist</span>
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
                    className="py-2 px-3.5 rounded-full bg-[#1a73e8] hover:bg-[#1557b0] text-white text-xs font-bold transition cursor-pointer whitespace-nowrap"
                  >
                    Practice AI Quiz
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
