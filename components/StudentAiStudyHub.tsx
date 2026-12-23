"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  BookMarked,
  BrainCircuit,
  Calendar,
  CheckCircle2,
  Flame,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Target,
  Timer,
  Trophy,
  Zap,
} from "lucide-react";
import {
  EXAM_PRESETS,
  type ExamPresetId,
  type QuizDifficulty,
  type QuizQuestion,
  type TutorMode,
} from "@/lib/studentAi";
import { daysUntilExam, type LeaderboardEntry, type QuizAttemptSummary } from "@/lib/studyProgress";

interface MistakeNote {
  question: string;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  explanation: string;
  topicTag: string;
  exam: string;
  savedAt: string;
}

interface StudyProgressData {
  available: boolean;
  streakDays: number;
  totalMinutesToday: number;
  recentQuizzes: QuizAttemptSummary[];
  weakTopics: Array<{ topic: string; misses: number }>;
  leaderboard: LeaderboardEntry[];
}

interface StudentAiStudyHubProps {
  slug: string;
  studentId: number;
  initialExamTag?: string | null;
  requestedTab?: "quiz" | "tutor" | "timer" | "progress";
}

export default function StudentAiStudyHub({
  slug,
  studentId,
  initialExamTag,
  requestedTab,
}: StudentAiStudyHubProps) {
  const storageKey = `karopadhai_study_hub_${slug}_${studentId}`;
  const mistakesKey = `karopadhai_mistakes_${slug}_${studentId}`;
  const [subTab, setSubTab] = useState<"quiz" | "tutor" | "timer" | "mistakes" | "progress">(requestedTab || "quiz");

  useEffect(() => {
    if (requestedTab) {
      setSubTab(requestedTab);
    }
  }, [requestedTab]);

  // Exam Countdown & Daily Challenge state
  const [examDate, setExamDate] = useState<string>(() => {
    if (typeof window === "undefined") return "";
    try {
      return localStorage.getItem(`${storageKey}_exam_date`) || "";
    } catch {
      return "";
    }
  });
  const [dailyDoneDate, setDailyDoneDate] = useState<string>(() => {
    if (typeof window === "undefined") return "";
    try {
      return localStorage.getItem(`${storageKey}_daily_done`) || "";
    } catch {
      return "";
    }
  });
  const [isDailyRun, setIsDailyRun] = useState(false);

  // Mistake Notebook state
  const [mistakes, setMistakes] = useState<MistakeNote[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      const raw = localStorage.getItem(mistakesKey);
      return raw ? (JSON.parse(raw) as MistakeNote[]) : [];
    } catch {
      return [];
    }
  });

  // Exam profile state
  const [examId, setExamId] = useState<ExamPresetId>(() => {
    if (typeof window === "undefined") return "upsc";
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as { examId?: ExamPresetId };
        if (parsed.examId && EXAM_PRESETS.some((p) => p.id === parsed.examId)) {
          return parsed.examId;
        }
      }
    } catch {
      // ignore
    }
    return "upsc";
  });
  const [customExamName, setCustomExamName] = useState(() => {
    if (typeof window === "undefined") return initialExamTag || "";
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as { customExamName?: string };
        if (parsed.customExamName) return parsed.customExamName;
      }
    } catch {
      // ignore
    }
    return initialExamTag || "";
  });
  const [remainingToday, setRemainingToday] = useState<number | null>(null);
  const [progress, setProgress] = useState<StudyProgressData | null>(null);

  const activePreset = useMemo(
    () => EXAM_PRESETS.find((e) => e.id === examId) || EXAM_PRESETS[0],
    [examId]
  );
  const activeExamLabel =
    examId === "custom" && customExamName.trim()
      ? customExamName.trim()
      : activePreset.label;

  // Quiz state
  const [subject, setSubject] = useState<string>(activePreset.subjects[0]);
  const [topic, setTopic] = useState("");
  const [difficulty, setDifficulty] = useState<QuizDifficulty>("medium");
  const [count, setCount] = useState<number>(5);
  const [quizLoading, setQuizLoading] = useState(false);
  const [quizError, setQuizError] = useState<string | null>(null);
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [submittedQuiz, setSubmittedQuiz] = useState(false);

  // Tutor state
  const [tutorMode, setTutorMode] = useState<TutorMode>("explain");
  const [doubtText, setDoubtText] = useState("");
  const [tutorLoading, setTutorLoading] = useState(false);
  const [tutorError, setTutorError] = useState<string | null>(null);
  const [tutorReply, setTutorReply] = useState<string | null>(null);

  // Focus sprint timer state (local-only, zero DB writes)
  const [presetMinutes, setPresetMinutes] = useState<25 | 50>(25);
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [timerRunning, setTimerRunning] = useState(false);
  const [sprintsToday, setSprintsToday] = useState(() => {
    if (typeof window === "undefined") return 0;
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as { sprintDate?: string; sprintsToday?: number };
        const todayStr = new Date().toISOString().slice(0, 10);
        if (parsed.sprintDate === todayStr && typeof parsed.sprintsToday === "number") {
          return parsed.sprintsToday;
        }
      }
    } catch {
      // ignore
    }
    return 0;
  });

  const loadProgress = useCallback(async () => {
    try {
      const res = await fetch(`/api/libraries/${encodeURIComponent(slug)}/student/study-progress`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const json = (await res.json()) as StudyProgressData;
      setProgress(json);
    } catch {
      // ignore
    }
  }, [slug]);

  useEffect(() => {
    let active = true;
    fetch(`/api/libraries/${encodeURIComponent(slug)}/student/study-progress`, { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok || !active) return;
        const json = (await res.json()) as StudyProgressData;
        if (active) setProgress(json);
      })
      .catch(() => {
        // ignore
      });
    return () => {
      active = false;
    };
  }, [slug]);

  const persistPrefs = (nextExamId: ExamPresetId, nextCustom: string, nextSprints: number) => {
    if (typeof window === "undefined") return;
    try {
      localStorage.setItem(
        storageKey,
        JSON.stringify({
          examId: nextExamId,
          customExamName: nextCustom,
          sprintDate: new Date().toISOString().slice(0, 10),
          sprintsToday: nextSprints,
        })
      );
    } catch {
      // Ignore storage errors
    }
  };

  useEffect(() => {
    if (!timerRunning) return;
    const interval = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          setSprintsToday((countPrev) => {
            const next = countPrev + 1;
            persistPrefs(examId, customExamName, next);
            return next;
          });
          fetch(`/api/libraries/${encodeURIComponent(slug)}/student/study-progress`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              type: "sprint",
              exam: activeExamLabel,
              minutes: presetMinutes,
            }),
          })
            .then(() => loadProgress())
            .catch(() => {});
          return presetMinutes * 60;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timerRunning, presetMinutes, examId, customExamName]);

  const handleSelectExam = (nextId: ExamPresetId) => {
    setExamId(nextId);
    const preset = EXAM_PRESETS.find((e) => e.id === nextId);
    if (preset) setSubject(preset.subjects[0]);
    persistPrefs(nextId, customExamName, sprintsToday);
  };

  const handleGenerateQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    setQuizError(null);
    setIsDailyRun(false);
    setQuizLoading(true);
    setSubmittedQuiz(false);
    setAnswers({});

    try {
      const res = await fetch(`/api/libraries/${encodeURIComponent(slug)}/student/ai/quiz`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          exam: activeExamLabel,
          subject,
          topic: topic.trim() || subject,
          difficulty,
          count,
        }),
      });
      const json = (await res.json()) as {
        error?: string;
        questions?: QuizQuestion[];
        remainingToday?: number;
      };
      if (!res.ok || !json.questions) {
        setQuizError(json.error || "Could not generate quiz right now.");
        return;
      }
      setQuestions(json.questions);
      if (typeof json.remainingToday === "number") {
        setRemainingToday(json.remainingToday);
      }
    } catch {
      setQuizError("Network error while generating quiz.");
    } finally {
      setQuizLoading(false);
    }
  };

  const handleAskTutor = async (e: React.FormEvent) => {
    e.preventDefault();
    setTutorError(null);
    if (doubtText.trim().length < 3) {
      setTutorError("Please enter a question or topic (at least 3 characters).");
      return;
    }
    setTutorLoading(true);
    try {
      const res = await fetch(`/api/libraries/${encodeURIComponent(slug)}/student/ai/tutor`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          exam: activeExamLabel,
          question: doubtText.trim(),
          mode: tutorMode,
        }),
      });
      const json = (await res.json()) as {
        error?: string;
        reply?: string;
        remainingToday?: number;
      };
      if (!res.ok || !json.reply) {
        setTutorError(json.error || "Could not get an answer right now.");
        return;
      }
      setTutorReply(json.reply);
      if (typeof json.remainingToday === "number") {
        setRemainingToday(json.remainingToday);
      }
    } catch {
      setTutorError("Network error while asking AI mentor.");
    } finally {
      setTutorLoading(false);
    }
  };

  const scoreCount = useMemo(() => {
    if (!submittedQuiz) return 0;
    return questions.reduce((acc, q) => (answers[q.id] === q.correctIndex ? acc + 1 : acc), 0);
  }, [submittedQuiz, questions, answers]);

  const weakTopics = useMemo(() => {
    if (!submittedQuiz) return [];
    const missed = questions
      .filter((q) => answers[q.id] !== q.correctIndex)
      .map((q) => q.topicTag);
    return Array.from(new Set(missed));
  }, [submittedQuiz, questions, answers]);

  const handleStartDailyChallenge = async () => {
    setSubTab("quiz");
    setQuizError(null);
    setIsDailyRun(true);
    setQuizLoading(true);
    setSubmittedQuiz(false);
    setAnswers({});

    try {
      const res = await fetch(`/api/libraries/${encodeURIComponent(slug)}/student/ai/quiz`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          exam: activeExamLabel,
          subject: activePreset.subjects[0],
          topic: `Daily Mixed High-Yield Revision (${activePreset.subjects.slice(0, 3).join(", ")})`,
          difficulty: "medium",
          count: 5,
        }),
      });
      const json = (await res.json()) as {
        error?: string;
        questions?: QuizQuestion[];
        remainingToday?: number;
      };
      if (!res.ok || !json.questions) {
        setQuizError(json.error || "Could not start Daily Challenge right now.");
        setIsDailyRun(false);
        return;
      }
      setQuestions(json.questions);
      if (typeof json.remainingToday === "number") {
        setRemainingToday(json.remainingToday);
      }
    } catch {
      setQuizError("Network error while starting Daily Challenge.");
      setIsDailyRun(false);
    } finally {
      setQuizLoading(false);
    }
  };

  const handleRemoveMistake = (questionText: string) => {
    setMistakes((prev) => {
      const next = prev.filter((m) => m.question !== questionText);
      if (typeof window !== "undefined") {
        try {
          localStorage.setItem(mistakesKey, JSON.stringify(next));
        } catch {
          // ignore
        }
      }
      return next;
    });
  };

  const todayIso = new Date().toISOString().slice(0, 10);
  const examDaysLeft = examDate ? daysUntilExam(examDate, todayIso) : null;
  const dailyCompletedToday = dailyDoneDate === todayIso;

  const formattedTimer = `${String(Math.floor(secondsLeft / 60)).padStart(2, "0")}:${String(
    secondsLeft % 60
  ).padStart(2, "0")}`;

  return (
    <section className="bg-card-bg border border-panel-border rounded-3xl p-6 sm:p-8 shadow-sm space-y-6">
      {/* Header & Exam Selector */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-panel-border">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#1a73e8] dark:text-blue-400">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Your Personal AI Exam Coach • Free for Library Members</span>
          </span>
          <h3 className="text-lg font-black tracking-tight text-foreground mt-0.5">
            AI Study Hub
          </h3>
        </div>
        {remainingToday !== null && (
          <span className="self-start sm:self-auto text-[11px] font-bold px-3 py-1 rounded-full bg-[#1a73e8]/10 text-[#1a73e8] dark:text-blue-300 border border-[#1a73e8]/20 tabular-nums">
            {remainingToday} AI requests left today
          </span>
        )}
      </div>

      {/* Target Exam Pills */}
      <div className="space-y-2.5">
        <div className="text-xs font-bold text-text-muted">Target Exam</div>
        <div className="flex flex-wrap gap-2">
          {EXAM_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => handleSelectExam(preset.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                examId === preset.id
                  ? "bg-foreground text-background border-foreground shadow-xs"
                  : "bg-input-bg text-text-muted border-panel-border hover:text-foreground"
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>
        {examId === "custom" && (
          <input
            type="text"
            maxLength={50}
            value={customExamName}
            onChange={(e) => {
              setCustomExamName(e.target.value);
              persistPrefs(examId, e.target.value, sprintsToday);
            }}
            placeholder="Enter your exam name (e.g. GATE CSE, CLAT, CAT)"
            className="w-full mt-2 bg-background border border-panel-border rounded-xl px-3.5 py-2 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        )}
      </div>

      {/* Exam Countdown & Daily 5-Question Challenge Strip */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="p-4 rounded-2xl bg-input-bg border border-panel-border flex items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-text-muted">
              <Calendar className="w-3.5 h-3.5 text-[#1a73e8]" />
              <span>Exam Countdown</span>
            </div>
            <div className="text-sm font-black text-foreground">
              {examDaysLeft === null
                ? "Set your target exam date"
                : examDaysLeft > 0
                ? `${examDaysLeft} day${examDaysLeft === 1 ? "" : "s"} left for ${activeExamLabel}`
                : examDaysLeft === 0
                ? `Exam Day! All the best!`
                : "Target date passed — set next date"}
            </div>
          </div>
          <input
            type="date"
            aria-label="Target exam date"
            value={examDate}
            onChange={(e) => {
              const val = e.target.value;
              setExamDate(val);
              if (typeof window !== "undefined") {
                try {
                  localStorage.setItem(`${storageKey}_exam_date`, val);
                } catch {
                  // ignore
                }
              }
            }}
            className="bg-card-bg border border-panel-border rounded-xl px-2.5 py-1.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-[#1a73e8] shrink-0"
          />
        </div>

        <div className="p-4 rounded-2xl bg-gradient-to-r from-[#1a73e8]/10 to-emerald-500/10 border border-[#1a73e8]/25 flex items-center justify-between gap-3">
          <div className="space-y-0.5 min-w-0">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#1a73e8] dark:text-blue-300">
              <Zap className="w-3.5 h-3.5" />
              <span>Daily 5-Q Challenge</span>
            </div>
            <div className="text-xs text-text-muted">
              {dailyCompletedToday
                ? "✓ Completed today! Keep your streak going."
                : "2-min mixed high-yield drill for today"}
            </div>
          </div>
          <button
            type="button"
            disabled={quizLoading}
            onClick={handleStartDailyChallenge}
            className="px-3.5 py-2 rounded-xl bg-[#1a73e8] hover:bg-[#1557b0] text-white text-xs font-bold transition cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            {dailyCompletedToday ? "Replay" : "Start →"}
          </button>
        </div>
      </div>

      {/* Sub-mode Switcher */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 p-1.5 rounded-2xl bg-input-bg border border-panel-border text-xs font-bold">
        <button
          type="button"
          onClick={() => setSubTab("quiz")}
          className={`py-2.5 px-3 rounded-xl transition cursor-pointer flex items-center justify-center gap-1.5 ${
            subTab === "quiz"
              ? "bg-[#1a73e8] text-white shadow-sm"
              : "text-text-muted hover:text-foreground"
          }`}
        >
          <Target className="w-3.5 h-3.5" />
          <span>Practice Quiz</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab("tutor")}
          className={`py-2.5 px-3 rounded-xl transition cursor-pointer flex items-center justify-center gap-1.5 ${
            subTab === "tutor"
              ? "bg-[#1a73e8] text-white shadow-sm"
              : "text-text-muted hover:text-foreground"
          }`}
        >
          <BrainCircuit className="w-3.5 h-3.5" />
          <span>AI Mentor</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab("mistakes")}
          className={`py-2.5 px-3 rounded-xl transition cursor-pointer flex items-center justify-center gap-1.5 ${
            subTab === "mistakes"
              ? "bg-[#1a73e8] text-white shadow-sm"
              : "text-text-muted hover:text-foreground"
          }`}
        >
          <BookMarked className="w-3.5 h-3.5" />
          <span>Mistakes ({mistakes.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab("timer")}
          className={`py-2.5 px-3 rounded-xl transition cursor-pointer flex items-center justify-center gap-1.5 ${
            subTab === "timer"
              ? "bg-[#1a73e8] text-white shadow-sm"
              : "text-text-muted hover:text-foreground"
          }`}
        >
          <Timer className="w-3.5 h-3.5" />
          <span>Focus Timer</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab("progress")}
          className={`py-2.5 px-3 rounded-xl transition cursor-pointer flex items-center justify-center gap-1.5 ${
            subTab === "progress"
              ? "bg-[#1a73e8] text-white shadow-sm"
              : "text-text-muted hover:text-foreground"
          }`}
        >
          <Trophy className="w-3.5 h-3.5" />
          <span>Progress &amp; Rank</span>
        </button>
      </div>

      {/* ─── SUB-TAB 1: AI PRACTICE QUIZ ─── */}
      {subTab === "quiz" && (
        <div className="space-y-5">
          <form onSubmit={handleGenerateQuiz} className="space-y-3.5">
            <div>
              <div className="text-xs font-bold text-text-muted mb-1.5">Subject</div>
              <div className="flex flex-wrap gap-1.5">
                {activePreset.subjects.map((subj) => (
                  <button
                    key={subj}
                    type="button"
                    onClick={() => setSubject(subj)}
                    className={`px-3 py-1 rounded-lg text-[11px] font-semibold border transition cursor-pointer ${
                      subject === subj
                        ? "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/30"
                        : "bg-background text-text-muted border-panel-border hover:text-foreground"
                    }`}
                  >
                    {subj}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-1">
                <label htmlFor="ai_quiz_topic" className="block text-xs font-bold text-text-muted mb-1">
                  Topic (Optional)
                </label>
                <input
                  id="ai_quiz_topic"
                  type="text"
                  maxLength={100}
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder={`e.g. ${subject}`}
                  className="w-full bg-background border border-panel-border rounded-xl px-3 py-2 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>

              <div>
                <label htmlFor="ai_quiz_diff" className="block text-xs font-bold text-text-muted mb-1">
                  Difficulty
                </label>
                <select
                  id="ai_quiz_diff"
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value as QuizDifficulty)}
                  className="w-full bg-background border border-panel-border rounded-xl px-3 py-2 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-rose-500"
                >
                  <option value="easy">Easy (Foundation)</option>
                  <option value="medium">Medium (Exam Level)</option>
                  <option value="hard">Hard (Rank Booster)</option>
                </select>
              </div>

              <div>
                <label htmlFor="ai_quiz_count" className="block text-xs font-bold text-text-muted mb-1">
                  Questions
                </label>
                <select
                  id="ai_quiz_count"
                  value={count}
                  onChange={(e) => setCount(Number(e.target.value))}
                  className="w-full bg-background border border-panel-border rounded-xl px-3 py-2 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-rose-500"
                >
                  <option value={3}>3 MCQs (Quick)</option>
                  <option value={5}>5 MCQs (Standard)</option>
                  <option value={10}>10 MCQs (Mini Test)</option>
                </select>
              </div>
            </div>

            {quizError && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-700 dark:text-rose-300 text-xs">
                {quizError}
              </div>
            )}

            <button
              type="submit"
              disabled={quizLoading}
              className="w-full sm:w-auto px-5 py-2.5 rounded-full bg-[#1a73e8] hover:bg-[#1557b0] text-white text-xs font-bold transition cursor-pointer disabled:opacity-60 inline-flex items-center justify-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{quizLoading ? "Generating PYQ-style Quiz..." : `Generate ${count} ${activeExamLabel} MCQs →`}</span>
            </button>
          </form>

          {questions.length > 0 && (
            <div className="space-y-4 pt-3 border-t border-panel-border">
              {submittedQuiz && (
                <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-black text-foreground">
                      Score: {scoreCount} / {questions.length}
                    </span>
                    <span className="text-xs font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                      {Math.round((scoreCount / questions.length) * 100)}% Accuracy
                    </span>
                  </div>
                  {weakTopics.length > 0 ? (
                    <p className="text-xs text-text-muted">
                      Focus next on: <strong className="text-foreground">{weakTopics.join(", ")}</strong>
                    </p>
                  ) : (
                    <p className="text-xs text-emerald-700 dark:text-emerald-300">
                      Perfect score! All subtopics mastered.
                    </p>
                  )}
                </div>
              )}

              {questions.map((q, idx) => {
                const chosen = answers[q.id];
                return (
                  <div
                    key={q.id}
                    className="p-4 rounded-2xl bg-input-bg border border-panel-border space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs sm:text-sm font-bold text-foreground leading-relaxed">
                        {idx + 1}. {q.question}
                      </p>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-card-bg border border-panel-border text-text-muted shrink-0">
                        {q.topicTag}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 gap-2">
                      {q.options.map((opt, optIdx) => {
                        const isSelected = chosen === optIdx;
                        const isCorrect = q.correctIndex === optIdx;
                        let styleClass =
                          "bg-card-bg border-panel-border text-foreground hover:border-foreground/30";
                        if (submittedQuiz) {
                          if (isCorrect) {
                            styleClass =
                              "bg-emerald-500/15 border-emerald-500/50 text-emerald-800 dark:text-emerald-200 font-semibold";
                          } else if (isSelected && !isCorrect) {
                            styleClass =
                              "bg-rose-500/15 border-rose-500/50 text-rose-800 dark:text-rose-200";
                          }
                        } else if (isSelected) {
                          styleClass =
                            "bg-foreground text-background border-foreground font-semibold";
                        }

                        return (
                          <button
                            key={optIdx}
                            type="button"
                            disabled={submittedQuiz}
                            onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: optIdx }))}
                            className={`text-left px-3.5 py-2.5 rounded-xl border text-xs transition cursor-pointer disabled:cursor-default ${styleClass}`}
                          >
                            <span className="font-mono mr-2 opacity-70">
                              {String.fromCharCode(65 + optIdx)}.
                            </span>
                            {opt}
                          </button>
                        );
                      })}
                    </div>

                    {submittedQuiz && (
                      <div className="text-xs text-text-muted bg-card-bg border border-panel-border rounded-xl p-3 leading-relaxed">
                        <strong className="text-foreground">Explanation: </strong>
                        {q.explanation}
                      </div>
                    )}
                  </div>
                );
              })}

              {!submittedQuiz && (
                <button
                  type="button"
                  onClick={() => {
                    setSubmittedQuiz(true);
                    const finalScore = questions.reduce(
                      (acc, q) => (answers[q.id] === q.correctIndex ? acc + 1 : acc),
                      0
                    );
                    const wrongQuestions = questions.filter((q) => answers[q.id] !== q.correctIndex);
                    const missedTopics = Array.from(new Set(wrongQuestions.map((q) => q.topicTag)));

                    // Auto-save wrong answers to Mistake Notebook
                    if (wrongQuestions.length > 0) {
                      setMistakes((prev) => {
                        const existing = new Set(prev.map((m) => m.question));
                        const additions: MistakeNote[] = wrongQuestions
                          .filter((q) => !existing.has(q.question))
                          .map((q) => ({
                            question: q.question,
                            options: q.options,
                            correctIndex: q.correctIndex,
                            explanation: q.explanation,
                            topicTag: q.topicTag,
                            exam: activeExamLabel,
                            savedAt: todayIso,
                          }));
                        const next = [...additions, ...prev].slice(0, 50);
                        if (typeof window !== "undefined") {
                          try {
                            localStorage.setItem(mistakesKey, JSON.stringify(next));
                          } catch {
                            // ignore
                          }
                        }
                        return next;
                      });
                    }

                    if (isDailyRun) {
                      setDailyDoneDate(todayIso);
                      if (typeof window !== "undefined") {
                        try {
                          localStorage.setItem(`${storageKey}_daily_done`, todayIso);
                        } catch {
                          // ignore
                        }
                      }
                    }

                    fetch(`/api/libraries/${encodeURIComponent(slug)}/student/study-progress`, {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        type: "quiz",
                        exam: activeExamLabel,
                        subject,
                        topic: isDailyRun ? "Daily 5-Q Challenge" : (topic.trim() || subject),
                        difficulty,
                        score: finalScore,
                        total_questions: questions.length,
                        weak_topics: missedTopics,
                      }),
                    })
                      .then(() => loadProgress())
                      .catch(() => {});
                  }}
                  disabled={Object.keys(answers).length === 0}
                  className="px-5 py-2.5 rounded-full bg-foreground text-background text-xs font-bold hover:opacity-90 transition cursor-pointer disabled:opacity-50"
                >
                  Submit &amp; Check Answers
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* ─── SUB-TAB 2: AI DOUBT SOLVER ─── */}
      {subTab === "tutor" && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: "explain", label: "Explain Simply" },
              { id: "mnemonic", label: "Memory Trick" },
              { id: "revision_notes", label: "5-Point Revision" },
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setTutorMode(m.id as TutorMode)}
                className={`px-3 py-1.5 rounded-full text-xs font-bold border transition cursor-pointer ${
                  tutorMode === m.id
                    ? "bg-indigo-600 text-white border-indigo-600"
                    : "bg-background text-text-muted border-panel-border hover:text-foreground"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <form onSubmit={handleAskTutor} className="space-y-3">
            <textarea
              rows={3}
              maxLength={1200}
              value={doubtText}
              onChange={(e) => setDoubtText(e.target.value)}
              placeholder={`Ask any ${activeExamLabel} doubt in English or Hinglish (e.g. "Explain Article 356 simply" or "Trick to remember Cranial Nerves")`}
              className="w-full bg-background border border-panel-border rounded-2xl px-4 py-3 text-xs text-foreground leading-relaxed focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            {tutorError && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-700 dark:text-rose-300 text-xs">
                {tutorError}
              </div>
            )}
            <button
              type="submit"
              disabled={tutorLoading}
              className="px-5 py-2.5 rounded-full bg-foreground text-background text-xs font-bold hover:opacity-90 transition cursor-pointer disabled:opacity-60"
            >
              {tutorLoading ? "Thinking..." : "Ask AI Mentor →"}
            </button>
          </form>

          {tutorReply && (
            <div className="p-4 rounded-2xl bg-input-bg border border-panel-border text-xs text-foreground whitespace-pre-wrap leading-relaxed">
              {tutorReply}
            </div>
          )}
        </div>
      )}

      {/* ─── SUB-TAB 3: MISTAKE NOTEBOOK ─── */}
      {subTab === "mistakes" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h4 className="text-sm font-black text-foreground">Mistake Notebook</h4>
              <p className="text-xs text-text-muted">
                Every wrong MCQ from your quizzes is saved here for weekend revision.
              </p>
            </div>
          </div>

          {mistakes.length === 0 ? (
            <div className="p-8 rounded-2xl border border-dashed border-panel-border text-center text-xs text-text-muted">
              No saved mistakes yet! Wrong answers from Practice Quizzes or the Daily 5-Q Challenge will appear here automatically.
            </div>
          ) : (
            <div className="space-y-3">
              {mistakes.map((m) => (
                <div
                  key={m.question}
                  className="p-4 rounded-2xl bg-input-bg border border-panel-border space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs sm:text-sm font-bold text-foreground leading-relaxed">
                      {m.question}
                    </p>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-lg bg-card-bg border border-panel-border text-text-muted shrink-0">
                      {m.topicTag}
                    </span>
                  </div>
                  <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                    Correct: {String.fromCharCode(65 + m.correctIndex)}. {m.options[m.correctIndex]}
                  </div>
                  <p className="text-xs text-text-muted leading-relaxed">{m.explanation}</p>
                  <div className="pt-1 flex items-center justify-between">
                    <span className="text-[10px] text-text-muted">
                      {m.exam} • Saved {m.savedAt}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveMistake(m.question)}
                      className="px-3 py-1 rounded-lg bg-emerald-500/12 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold cursor-pointer hover:bg-emerald-500/20 transition"
                    >
                      Mark Mastered ✓
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ─── SUB-TAB 4: FOCUS SPRINT TIMER ─── */}
      {subTab === "timer" && (
        <div className="p-6 rounded-2xl bg-input-bg border border-panel-border text-center space-y-5">
          <div className="flex items-center justify-center gap-2">
            {([25, 50] as const).map((mins) => (
              <button
                key={mins}
                type="button"
                onClick={() => {
                  setTimerRunning(false);
                  setPresetMinutes(mins);
                  setSecondsLeft(mins * 60);
                }}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition cursor-pointer ${
                  presetMinutes === mins
                    ? "bg-foreground text-background border-foreground"
                    : "bg-card-bg text-text-muted border-panel-border"
                }`}
              >
                {mins} min Sprint
              </button>
            ))}
          </div>

          <div className="text-5xl font-black font-mono tracking-tight text-foreground tabular-nums">
            {formattedTimer}
          </div>

          <div className="flex items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => setTimerRunning((r) => !r)}
              className="px-6 py-2.5 rounded-full bg-[#1a73e8] hover:bg-[#1557b0] text-white text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5"
            >
              {timerRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{timerRunning ? "Pause" : "Start Focus Sprint"}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTimerRunning(false);
                setSecondsLeft(presetMinutes * 60);
              }}
              className="px-4 py-2.5 rounded-full border border-panel-border bg-card-bg text-xs font-bold text-foreground cursor-pointer inline-flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          </div>

          <p className="text-xs text-text-muted">
            Completed today: <strong className="text-foreground tabular-nums">{sprintsToday}</strong>{" "}
            focus sprint{sprintsToday === 1 ? "" : "s"}
          </p>
        </div>
      )}

      {/* ─── SUB-TAB 4: PROGRESS, WEAK TOPICS & LEADERBOARD ─── */}
      {subTab === "progress" && (
        <div className="space-y-5">
          {!progress?.available ? (
            <div className="p-4 rounded-2xl bg-input-bg border border-panel-border text-xs text-text-muted space-y-1">
              <div className="font-bold text-foreground">Cloud Study Analytics Ready to Enable</div>
              <p>
                Once your library admin runs <code className="font-mono">supabase/ADD_STUDENT_STUDY_HUB.sql</code>, your study streaks, weak-topic history, and library leaderboard will sync across devices automatically.
              </p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-3 gap-3">
                <div className="p-4 rounded-2xl bg-input-bg border border-panel-border">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-text-muted flex items-center gap-1">
                    <Flame className="w-3 h-3 text-amber-500" />
                    <span>Study Streak</span>
                  </div>
                  <div className="text-lg font-black text-foreground mt-0.5 tabular-nums">
                    {progress.streakDays}d
                  </div>
                </div>
                <div className="p-4 rounded-2xl bg-input-bg border border-panel-border">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-text-muted flex items-center gap-1">
                    <Timer className="w-3 h-3 text-[#1a73e8]" />
                    <span>Focused Today</span>
                  </div>
                  <div className="text-lg font-black text-foreground mt-0.5 tabular-nums">
                    {progress.totalMinutesToday}m
                  </div>
                </div>
                <div className="p-4 rounded-2xl bg-input-bg border border-panel-border">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-text-muted flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                    <span>Quizzes</span>
                  </div>
                  <div className="text-lg font-black text-foreground mt-0.5 tabular-nums">
                    {progress.recentQuizzes.length}
                  </div>
                </div>
              </div>

              {progress.weakTopics.length > 0 && (
                <div className="space-y-2.5">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-text-muted">
                    Weak Topics to Revise
                  </h4>
                  <div className="flex flex-wrap gap-2">
                    {progress.weakTopics.map((w) => (
                      <button
                        key={w.topic}
                        type="button"
                        onClick={() => {
                          setTopic(w.topic);
                          setSubTab("quiz");
                        }}
                        className="px-3 py-1.5 rounded-full bg-rose-500/10 border border-rose-500/25 text-rose-700 dark:text-rose-300 text-xs font-bold hover:bg-rose-500/20 transition cursor-pointer"
                      >
                        Practice {w.topic} ({w.misses}) →
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {progress.leaderboard.length > 0 && (
                <div className="space-y-2.5">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-text-muted">
                    7-Day Library Focus Leaderboard
                  </h4>
                  <div className="space-y-2">
                    {progress.leaderboard.map((entry, idx) => (
                      <div
                        key={entry.student_id}
                        className={`flex items-center justify-between p-3 rounded-2xl border text-xs ${
                          entry.is_me
                            ? "bg-indigo-500/10 border-indigo-500/30"
                            : "bg-input-bg border-panel-border"
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-6 h-6 rounded-full bg-card-bg border border-panel-border flex items-center justify-center font-black text-[11px] shrink-0">
                            {idx + 1}
                          </span>
                          <div className="min-w-0">
                            <div className="font-bold text-foreground truncate">
                              {entry.display_name} {entry.is_me ? "(You)" : ""}
                            </div>
                            {entry.exam_tag && (
                              <div className="text-[10px] text-text-muted truncate">{entry.exam_tag}</div>
                            )}
                          </div>
                        </div>
                        <div className="font-mono font-bold text-foreground tabular-nums shrink-0">
                          {entry.total_minutes}m
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}
