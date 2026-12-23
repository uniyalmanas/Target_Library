import { NextResponse } from "next/server";
import { getStudentSession } from "@/lib/studentAuth";
import { checkRateLimit, recordFailedAttempt } from "@/lib/rateLimit";
import { generateStudentAiText, type TutorMode } from "@/lib/studentAi";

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
      question?: string;
      mode?: string;
    };

    const exam = (body.exam || "Competitive Exam").trim().slice(0, 60);
    const question = (body.question || "").trim().slice(0, 1200);
    const mode: TutorMode =
      body.mode === "mnemonic" || body.mode === "revision_notes" ? body.mode : "explain";

    if (question.length < 3) {
      return NextResponse.json(
        { error: "Please enter a question or topic (at least 3 characters)." },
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

    const modeDirective =
      mode === "mnemonic"
        ? "Focus on memorable mnemonics, acronyms, and quick elimination tricks for MCQs."
        : mode === "revision_notes"
        ? "Provide crisp 5-bullet high-yield revision notes with key facts, dates, formulas, or articles."
        : "Explain the concept step-by-step in simple, exam-oriented language with 1 quick example.";

    const systemInstruction = `You are a helpful Indian competitive exam mentor for ${exam} inside KaroPadhai.
${modeDirective}
Rules:
- If the student asks in Hindi or Hinglish, reply naturally in clear Hinglish/Hindi; otherwise reply in crisp Indian English.
- Keep answers concise, structured with short bullet points, and directly useful for exam revision.`;

    const { text, model } = await generateStudentAiText({
      systemInstruction,
      prompt: question,
      jsonMode: false,
      temperature: 0.35,
      maxOutputTokens: 900,
    });

    const updatedQuota = recordFailedAttempt(quotaKey, {
      windowMs: DAY_MS,
      maxAttempts: DAILY_AI_LIMIT,
      lockoutDurationMs: DAY_MS,
    });

    return NextResponse.json({
      reply: text,
      mode,
      remainingToday: updatedQuota.remaining,
      model,
    });
  } catch (err: unknown) {
    console.error("POST /api/libraries/[slug]/student/ai/tutor error:", err);
    return NextResponse.json(
      { error: "Failed to answer your doubt right now. Please try again." },
      { status: 500 }
    );
  }
}
