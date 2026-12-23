import { GoogleGenAI } from "@google/genai";

export const EXAM_PRESETS = [
  {
    id: "upsc",
    label: "UPSC / State PCS",
    subjects: ["Polity", "Economy", "Modern History", "Geography", "Environment", "Current Affairs"],
  },
  {
    id: "ssc",
    label: "SSC / Banking / Railways",
    subjects: ["Quantitative Aptitude", "Reasoning", "English", "General Awareness", "Static GK"],
  },
  {
    id: "neet",
    label: "NEET UG",
    subjects: ["Biology (NCERT)", "Organic Chemistry", "Inorganic Chemistry", "Physics"],
  },
  {
    id: "jee",
    label: "JEE Main / Advanced",
    subjects: ["Physics", "Physical Chemistry", "Organic Chemistry", "Mathematics"],
  },
  {
    id: "ca",
    label: "CA / Commerce",
    subjects: ["Accounting", "Corporate Law", "Taxation", "Economics"],
  },
  {
    id: "custom",
    label: "Other Competitive Exam",
    subjects: ["General Studies", "Aptitude", "Core Subject"],
  },
] as const;

export type ExamPresetId = (typeof EXAM_PRESETS)[number]["id"];
export type QuizDifficulty = "easy" | "medium" | "hard";
export type TutorMode = "explain" | "mnemonic" | "revision_notes";

export interface QuizQuestion {
  id: string;
  question: string;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  explanation: string;
  topicTag: string;
}

const STUDENT_AI_MODEL_FALLBACK = [
  "gemini-3.5-flash-lite",
  "gemini-flash-lite-latest",
  "gemini-3.8-flash",
  "gemini-flash-latest",
];

export function parseQuizQuestionsJson(raw: string): QuizQuestion[] {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  const parsed = JSON.parse(cleaned) as unknown;
  const rows = Array.isArray(parsed)
    ? parsed
    : (parsed && typeof parsed === "object" && Array.isArray((parsed as { questions?: unknown[] }).questions))
    ? (parsed as { questions: unknown[] }).questions
    : [];

  const valid: QuizQuestion[] = [];
  for (let i = 0; i < rows.length; i++) {
    const item = rows[i] as Record<string, unknown> | null;
    if (!item || typeof item !== "object") continue;

    const question = typeof item.question === "string" ? item.question.trim() : "";
    const rawOptions = Array.isArray(item.options) ? item.options : [];
    const options = rawOptions
      .slice(0, 4)
      .map((opt) => (typeof opt === "string" ? opt.trim() : String(opt ?? "").trim()));
    const correctIndexRaw = Number(item.correctIndex);
    const explanation =
      typeof item.explanation === "string" && item.explanation.trim()
        ? item.explanation.trim()
        : "Review the core concept for this topic.";
    const topicTag =
      typeof item.topicTag === "string" && item.topicTag.trim()
        ? item.topicTag.trim()
        : "Core Concept";

    if (
      question.length >= 10 &&
      options.length === 4 &&
      options.every((o) => o.length > 0) &&
      Number.isInteger(correctIndexRaw) &&
      correctIndexRaw >= 0 &&
      correctIndexRaw <= 3
    ) {
      valid.push({
        id: `q-${i + 1}`,
        question,
        options: [options[0], options[1], options[2], options[3]],
        correctIndex: correctIndexRaw as 0 | 1 | 2 | 3,
        explanation,
        topicTag,
      });
    }
  }

  return valid;
}

export async function generateStudentAiText({
  systemInstruction,
  prompt,
  jsonMode = false,
  temperature = 0.35,
  maxOutputTokens = 1600,
}: {
  systemInstruction: string;
  prompt: string;
  jsonMode?: boolean;
  temperature?: number;
  maxOutputTokens?: number;
}): Promise<{ text: string; model: string }> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured on the server.");
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { apiVersion: "v1beta", timeout: 8500 },
  });

  let lastErr: unknown = null;
  for (const model of STUDENT_AI_MODEL_FALLBACK) {
    try {
      const res = await Promise.race([
        ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            systemInstruction,
            temperature,
            maxOutputTokens,
            ...(jsonMode ? { responseMimeType: "application/json" } : {}),
          },
        }),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error(`Model ${model} timed out`)), 8000)
        ),
      ]);
      const text = res.text?.trim();
      if (text) {
        return { text, model };
      }
    } catch (err) {
      lastErr = err;
    }
  }

  throw lastErr instanceof Error ? lastErr : new Error("AI generation failed across fallback models.");
}
