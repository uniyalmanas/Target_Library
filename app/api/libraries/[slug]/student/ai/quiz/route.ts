import { NextResponse } from "next/server";
import { getStudentSession } from "@/lib/studentAuth";
import { checkRateLimit, recordFailedAttempt } from "@/lib/rateLimit";
import {
  generateStudentAiText,
  parseQuizQuestionsJson,
  type QuizDifficulty,
} from "@/lib/studentAi";

export const dynamic = "force-dynamic";

const DAILY_AI_LIMIT = 20;
const DAY_MS = 24 * 60 * 60 * 1000;

export async function POST(
  req: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await params;
    const session = getStudentSession(req, slug);
    if (!session) {
      return NextResponse.json(
        { error: "Please sign in to your student account to use the AI Study Hub." },
        { status: 401 }
      );
    }

    const body = (await req.json()) as {
      exam?: string;
      subject?: string;
      topic?: string;
      difficulty?: string;
      count?: number;
    };

    const exam = (body.exam || "UPSC / State PCS").trim().slice(0, 60);
    const subject = (body.subject || "General Studies").trim().slice(0, 60);
    const topic = (body.topic || subject).trim().slice(0, 120);
    const difficulty: QuizDifficulty =
      body.difficulty === "easy" || body.difficulty === "hard" ? body.difficulty : "medium";
    const count = Math.min(10, Math.max(3, Number(body.count) || 5));

    if (topic.length < 2) {
      return NextResponse.json(
        { error: "Please enter a valid subject or topic." },
        { status: 400 }
      );
    }

    if (!process.env.GEMINI_API_KEY) {
      return NextResponse.json(
        { error: "AI Study Hub is not configured on the server yet." },
        { status: 503 }
      );
    }

    const quotaKey = `student_ai_daily:${session.libraryId}:${session.studentId}`;
    const rate = checkRateLimit(quotaKey, {
      windowMs: DAY_MS,
      maxAttempts: DAILY_AI_LIMIT,
      lockoutDurationMs: DAY_MS,
    });
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Daily free AI limit reached (20 requests/day). Come back tomorrow!" },
        { status: 429 }
      );
    }

    const systemInstruction = `You are an expert Indian competitive exam question setter for ${exam}.
Generate ${count} high-yield, exam-accurate multiple-choice questions on Subject: "${subject}", Topic: "${topic}", Difficulty: "${difficulty}".
Return ONLY a valid JSON array of objects, where each object has:
- "question": string (clear, unambiguous question; include statement-based or assertion-reason style when appropriate for ${exam})
- "options": array of exactly 4 distinct option strings (without "A.", "B." prefixes)
- "correctIndex": integer 0, 1, 2, or 3
- "explanation": concise 1-3 sentence explanation of why the correct option is right
- "topicTag": short 2-4 word subtopic label`;

    const prompt = `Create ${count} ${difficulty}-level MCQs for ${exam} (${subject} - ${topic}). Output strictly JSON array.`;

    const { text, model } = await generateStudentAiText({
      systemInstruction,
      prompt,
      jsonMode: true,
      temperature: 0.3,
      maxOutputTokens: 2000,
    });

    const questions = parseQuizQuestionsJson(text);
    if (questions.length === 0) {
      return NextResponse.json(
        { error: "Could not format quiz questions. Please try a slightly broader topic." },
        { status: 502 }
      );
    }

    const updatedQuota = recordFailedAttempt(quotaKey, {
      windowMs: DAY_MS,
      maxAttempts: DAILY_AI_LIMIT,
      lockoutDurationMs: DAY_MS,
    });

    return NextResponse.json({
      questions,
      exam,
      subject,
      topic,
      difficulty,
      remainingToday: updatedQuota.remaining,
      model,
    });
  } catch (err: unknown) {
    console.error("POST /api/libraries/[slug]/student/ai/quiz error:", err);
    return NextResponse.json(
      { error: "Failed to generate practice quiz right now. Please try again." },
      { status: 500 }
    );
  }
}
