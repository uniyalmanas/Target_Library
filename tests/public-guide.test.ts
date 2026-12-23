import { beforeAll, describe, expect, it } from "vitest";

beforeAll(() => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://example.supabase.co";
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "test-publishable-key";
});

describe("Public Hinglish AI Guide API", () => {
  it("validates mode and short questions on POST /api/public/guide", async () => {
    const { POST } = await import("@/app/api/public/guide/route");

    const badMode = await POST(
      new Request("http://localhost:3000/api/public/guide", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "invalid" }),
      })
    );
    expect(badMode.status).toBe(400);

    const shortQuestion = await POST(
      new Request("http://localhost:3000/api/public/guide", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "ask", question: "hi" }),
      })
    );
    expect(shortQuestion.status).toBe(400);
  });

  it("returns Hinglish librarian guidance fallback when GEMINI_API_KEY is unset", async () => {
    const prevKey = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;

    try {
      const { POST } = await import("@/app/api/public/guide/route");
      const res = await POST(
        new Request("http://localhost:3000/api/public/guide", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-forwarded-for": "198.51.100.42",
          },
          body: JSON.stringify({
            mode: "ask",
            question: "WhatsApp pe fee reminder kaise bheje?",
          }),
        })
      );
      expect(res.status).toBe(200);
      const json = (await res.json()) as { reply?: string };
      expect(json.reply).toContain("WhatsApp");

      const hindiRes = await POST(
        new Request("http://localhost:3000/api/public/guide", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-forwarded-for": "198.51.100.43",
          },
          body: JSON.stringify({
            mode: "ask",
            language: "hindi",
            question: "नया स्टूडेंट एडमिट कैसे करें?",
          }),
        })
      );
      expect(hindiRes.status).toBe(200);
      const hindiJson = (await hindiRes.json()) as { reply?: string };
      expect(hindiJson.reply).toContain("स्टूडेंट");
    } finally {
      if (prevKey !== undefined) process.env.GEMINI_API_KEY = prevKey;
    }
  });
});
