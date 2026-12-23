import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { getStudentSession } from "@/lib/studentAuth";
import { isMissingSchemaError } from "@/lib/reviews";
import { getTodayIST, computeEndDate } from "@/lib/dates";
import {
  aggregateWeakTopics,
  computeStudyStreak,
  toPublicDisplayName,
  type LeaderboardEntry,
  type QuizAttemptSummary,
} from "@/lib/studyProgress";

export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await params;
    const session = getStudentSession(req, slug);
    if (!session) {
      return NextResponse.json({ error: "Student sign-in required." }, { status: 401 });
    }

    const today = getTodayIST();
    const weekStart = computeEndDate(today, -7);

    const [quizRes, mySessionRes, boardRes] = await Promise.all([
      supabase
        .from("student_quiz_attempts")
        .select("id, exam, subject, topic, difficulty, score, total_questions, weak_topics, study_date, created_at")
        .eq("library_id", session.libraryId)
        .eq("student_id", session.studentId)
        .order("created_at", { ascending: false })
        .limit(20),
      supabase
        .from("student_study_sessions")
        .select("minutes, study_date")
        .eq("library_id", session.libraryId)
        .eq("student_id", session.studentId)
        .order("study_date", { ascending: false })
        .limit(120),
      supabase
        .from("student_study_sessions")
        .select("student_id, display_name, exam_tag, minutes, study_date")
        .eq("library_id", session.libraryId)
        .gte("study_date", weekStart)
        .limit(500),
    ]);

    if (
      isMissingSchemaError(quizRes.error) ||
      isMissingSchemaError(mySessionRes.error) ||
      isMissingSchemaError(boardRes.error)
    ) {
      return NextResponse.json({
        available: false,
        streakDays: 0,
        totalMinutesToday: 0,
        recentQuizzes: [],
        weakTopics: [],
        leaderboard: [],
      });
    }

    const recentQuizzes = (quizRes.data || []) as QuizAttemptSummary[];
    const mySessions = (mySessionRes.data || []) as Array<{ minutes: number; study_date: string }>;
    const boardRows = (boardRes.data || []) as Array<{
      student_id: number;
      display_name: string;
      exam_tag: string | null;
      minutes: number;
    }>;

    const totalMinutesToday = mySessions
      .filter((s) => s.study_date === today)
      .reduce((acc, s) => acc + Number(s.minutes || 0), 0);

    const allDates = [
      ...mySessions.map((s) => s.study_date),
      ...recentQuizzes.map((q) => q.study_date),
    ];
    const streakDays = computeStudyStreak(allDates, today);
    const weakTopics = aggregateWeakTopics(recentQuizzes);

    const byStudent = new Map<number, LeaderboardEntry>();
    for (const row of boardRows) {
      const existing = byStudent.get(row.student_id);
      if (existing) {
        existing.total_minutes += Number(row.minutes || 0);
        existing.sprints_count += 1;
        if (!existing.exam_tag && row.exam_tag) existing.exam_tag = row.exam_tag;
      } else {
        byStudent.set(row.student_id, {
          student_id: row.student_id,
          display_name: row.display_name || "Student",
          exam_tag: row.exam_tag || null,
          total_minutes: Number(row.minutes || 0),
          sprints_count: 1,
          is_me: Number(row.student_id) === Number(session.studentId),
        });
      }
    }

    const leaderboard = Array.from(byStudent.values())
      .sort((a, b) => b.total_minutes - a.total_minutes)
      .slice(0, 10);

    return NextResponse.json({
      available: true,
      streakDays,
      totalMinutesToday,
      recentQuizzes,
      weakTopics,
      leaderboard,
    });
  } catch (err: unknown) {
    console.error("GET /api/libraries/[slug]/student/study-progress error:", err);
    return NextResponse.json({ error: "Failed to load study progress." }, { status: 500 });
  }
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await params;
    const session = getStudentSession(req, slug);
    if (!session) {
      return NextResponse.json({ error: "Student sign-in required." }, { status: 401 });
    }

    const body = (await req.json()) as {
      type?: "quiz" | "sprint";
      exam?: string;
      subject?: string;
      topic?: string;
      difficulty?: string;
      score?: number;
      total_questions?: number;
      weak_topics?: string[];
      minutes?: number;
    };

    const today = getTodayIST();

    if (body.type === "quiz") {
      const score = Number(body.score);
      const total = Number(body.total_questions);
      if (!Number.isInteger(score) || !Number.isInteger(total) || total <= 0 || score < 0 || score > total) {
        return NextResponse.json({ error: "Invalid quiz score payload." }, { status: 400 });
      }

      const weakTopics = Array.isArray(body.weak_topics)
        ? body.weak_topics.map((t) => String(t).trim().slice(0, 60)).filter(Boolean).slice(0, 10)
        : [];

      const { error } = await supabase.from("student_quiz_attempts").insert({
        library_id: session.libraryId,
        student_id: session.studentId,
        exam: (body.exam || "Competitive Exam").trim().slice(0, 60),
        subject: (body.subject || "General").trim().slice(0, 60),
        topic: (body.topic || "General").trim().slice(0, 100),
        difficulty: body.difficulty === "easy" || body.difficulty === "hard" ? body.difficulty : "medium",
        score,
        total_questions: total,
        weak_topics: weakTopics,
        study_date: today,
      });

      if (error) {
        if (isMissingSchemaError(error)) {
          return NextResponse.json({ saved: false, available: false });
        }
        console.error("POST study-progress quiz error:", error);
        return NextResponse.json({ error: "Could not save quiz attempt." }, { status: 500 });
      }

      return NextResponse.json({ saved: true, available: true });
    }

    if (body.type === "sprint") {
      const minutes = Number(body.minutes);
      if (!Number.isInteger(minutes) || minutes < 1 || minutes > 240) {
        return NextResponse.json({ error: "Invalid sprint duration." }, { status: 400 });
      }

      const { error } = await supabase.from("student_study_sessions").insert({
        library_id: session.libraryId,
        student_id: session.studentId,
        display_name: toPublicDisplayName(session.memberName),
        exam_tag: body.exam ? body.exam.trim().slice(0, 40) : null,
        minutes,
        study_date: today,
      });

      if (error) {
        if (isMissingSchemaError(error)) {
          return NextResponse.json({ saved: false, available: false });
        }
        console.error("POST study-progress sprint error:", error);
        return NextResponse.json({ error: "Could not save focus sprint." }, { status: 500 });
      }

      return NextResponse.json({ saved: true, available: true });
    }

    return NextResponse.json({ error: "Invalid progress type." }, { status: 400 });
  } catch (err: unknown) {
    console.error("POST /api/libraries/[slug]/student/study-progress error:", err);
    return NextResponse.json({ error: "Failed to save study progress." }, { status: 500 });
  }
}
