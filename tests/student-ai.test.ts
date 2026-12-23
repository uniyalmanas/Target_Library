import { beforeAll, describe, expect, it } from "vitest";
import { createStudentSessionToken, STUDENT_COOKIE_NAME } from "@/lib/studentAuth";
import { parseQuizQuestionsJson } from "@/lib/studentAi";
import { aggregateWeakTopics, computeStudyStreak, daysUntilExam } from "@/lib/studyProgress";

beforeAll(() => {
  process.env.SESSION_SECRET = process.env.SESSION_SECRET || "test-session-secret-32-chars-minimum";
  process.env.NEXT_PUBLIC_SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://example.supabase.co";
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "test-publishable-key";
});

describe("Student AI Study Hub", () => {
  it("parses and sanitizes structured quiz JSON from Gemini", () => {
    const raw = `\`\`\`json
    [
      {
        "question": "Which Article of the Indian Constitution deals with Right to Equality?",
        "options": ["Article 14", "Article 19", "Article 21", "Article 32"],
        "correctIndex": 0,
        "explanation": "Article 14 guarantees equality before law.",
        "topicTag": "Fundamental Rights"
      },
      {
        "question": "Too short",
        "options": ["A"],
        "correctIndex": 9
      }
    ]
    \`\`\``;

    const parsed = parseQuizQuestionsJson(raw);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].correctIndex).toBe(0);
    expect(parsed[0].topicTag).toBe("Fundamental Rights");
    expect(parsed[0].options).toEqual(["Article 14", "Article 19", "Article 21", "Article 32"]);
  });

  it("blocks unauthenticated and cross-tenant calls to POST /api/libraries/[slug]/student/ai/quiz", async () => {
    const { POST } = await import("@/app/api/libraries/[slug]/student/ai/quiz/route");

    const unauthReq = new Request("http://localhost:3000/api/libraries/target-library/student/ai/quiz", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ exam: "UPSC", subject: "Polity", topic: "Parliament" }),
    });
    const unauthRes = await POST(unauthReq, { params: Promise.resolve({ slug: "target-library" }) });
    expect(unauthRes.status).toBe(401);

    const wrongTenantToken = createStudentSessionToken({
      libraryId: "lib-other",
      slug: "other-library",
      studentId: 101,
      memberName: "Aarav",
      phone: "9876543210",
      authMethod: "pin",
    });

    const crossReq = new Request("http://localhost:3000/api/libraries/target-library/student/ai/quiz", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        cookie: `${STUDENT_COOKIE_NAME}=${wrongTenantToken}`,
      },
      body: JSON.stringify({ exam: "UPSC", subject: "Polity", topic: "Parliament" }),
    });
    const crossRes = await POST(crossReq, { params: Promise.resolve({ slug: "target-library" }) });
    expect(crossRes.status).toBe(401);
  });

  it("validates short questions on POST /api/libraries/[slug]/student/ai/tutor", async () => {
    const { POST } = await import("@/app/api/libraries/[slug]/student/ai/tutor/route");

    const token = createStudentSessionToken({
      libraryId: "lib-target",
      slug: "target-library",
      studentId: 12,
      memberName: "Priya",
      phone: "9876543210",
      authMethod: "pin",
    });

    const badReq = new Request("http://localhost:3000/api/libraries/target-library/student/ai/tutor", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        cookie: `${STUDENT_COOKIE_NAME}=${token}`,
      },
      body: JSON.stringify({ exam: "NEET", question: "hi" }),
    });
    const badRes = await POST(badReq, { params: Promise.resolve({ slug: "target-library" }) });
    expect(badRes.status).toBe(400);
  });

  it("computes consecutive study streaks and aggregates weak topics", () => {
    expect(computeStudyStreak(["2026-12-23", "2026-12-22", "2026-12-21", "2026-12-19"], "2026-12-23")).toBe(3);
    expect(computeStudyStreak(["2026-12-22", "2026-12-21"], "2026-12-23")).toBe(2);
    expect(computeStudyStreak(["2026-12-20"], "2026-12-23")).toBe(0);

    const weak = aggregateWeakTopics([
      { weak_topics: ["Polity", "Economy"] },
      { weak_topics: ["Polity", "History"] },
    ]);
    expect(weak[0]).toEqual({ topic: "Polity", misses: 2 });

    expect(daysUntilExam("2026-12-30", "2026-12-23")).toBe(7);
    expect(daysUntilExam("2026-12-23", "2026-12-23")).toBe(0);
    expect(daysUntilExam("invalid", "2026-12-23")).toBeNull();
  });

  it("blocks unauthenticated and invalid payloads on /api/libraries/[slug]/student/study-progress", async () => {
    const { GET, POST } = await import("@/app/api/libraries/[slug]/student/study-progress/route");

    const unauthGet = await GET(
      new Request("http://localhost:3000/api/libraries/target-library/student/study-progress"),
      { params: Promise.resolve({ slug: "target-library" }) }
    );
    expect(unauthGet.status).toBe(401);

    const token = createStudentSessionToken({
      libraryId: "lib-target",
      slug: "target-library",
      studentId: 12,
      memberName: "Priya Sharma",
      phone: "9876543210",
      authMethod: "pin",
    });

    const badPost = await POST(
      new Request("http://localhost:3000/api/libraries/target-library/student/study-progress", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          cookie: `${STUDENT_COOKIE_NAME}=${token}`,
        },
        body: JSON.stringify({ type: "sprint", minutes: 999 }),
      }),
      { params: Promise.resolve({ slug: "target-library" }) }
    );
    expect(badPost.status).toBe(400);
  });
});
