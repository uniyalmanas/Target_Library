import { NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { requireStaff } from "@/lib/serverAuth";
import { checkRateLimit } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

function pcmL16ToWav(pcmBuffer: Buffer, sampleRate = 24000, channels = 1): Buffer {
  const byteRate = sampleRate * channels * 2;
  const blockAlign = channels * 2;
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + pcmBuffer.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16); // PCM chunk size
  header.writeUInt16LE(1, 20); // AudioFormat = 1 (PCM)
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(16, 34); // BitsPerSample
  header.write("data", 36);
  header.writeUInt32LE(pcmBuffer.length, 40);
  return Buffer.concat([header, pcmBuffer]);
}

function cleanTextForSpeech(raw: string): string {
  return raw
    .replace(/\*\*/g, "")
    .replace(/[`#_~]/g, "")
    .replace(/₹\s*(\d+)/g, "$1 rupees ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 200);
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const slug = String(body?.slug || "").trim();
    const text = cleanTextForSpeech(String(body?.text || ""));

    if (!slug || !text) {
      return NextResponse.json({ error: "Missing slug or text." }, { status: 400 });
    }

    const auth = requireStaff(req, slug);
    if (!auth.authorized) {
      return NextResponse.json({ error: "Unauthorized" }, { status: auth.status || 401 });
    }

    const rate = checkRateLimit(`assistant_tts:${slug}:${auth.session?.role || "staff"}`, {
      windowMs: 60 * 1000,
      maxAttempts: 20,
      lockoutDurationMs: 60 * 1000,
    });
    if (!rate.allowed) {
      return NextResponse.json({ error: "Rate limit exceeded" }, { status: 429 });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json({ error: "GEMINI_API_KEY not configured" }, { status: 503 });
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { apiVersion: "v1beta", timeout: 22000 },
    });

    let inlineData: { data?: string; mimeType?: string } | undefined;
    for (const ttsModel of ["gemini-3.1-flash-tts-preview", "gemini-2.5-flash-preview-tts"]) {
      try {
        const response = await Promise.race([
          ai.models.generateContent({
            model: ttsModel,
            contents: `Speak this warmly and naturally in Indian English or Hindi as written: ${text}`,
            config: {
              responseModalities: ["AUDIO"],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName: "Aoede" },
                },
              },
            },
          }),
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error(`${ttsModel} timed out`)), 20000)
          ),
        ]);
        const part = response.candidates?.[0]?.content?.parts?.[0]?.inlineData;
        if (part?.data) {
          inlineData = part;
          break;
        }
      } catch {
        // try next TTS model
      }
    }

    if (!inlineData?.data) {
      return NextResponse.json({ error: "No audio returned" }, { status: 503 });
    }

    const rawBytes = Buffer.from(inlineData.data, "base64");
    const mime = (inlineData.mimeType || "").toLowerCase();
    const audioBuffer = mime.includes("l16") || mime.includes("pcm")
      ? pcmL16ToWav(rawBytes, 24000, 1)
      : rawBytes;

    return new NextResponse(new Uint8Array(audioBuffer), {
      status: 200,
      headers: {
        "Content-Type": mime.includes("l16") || mime.includes("pcm") ? "audio/wav" : (inlineData.mimeType || "audio/wav"),
        "Cache-Control": "no-store",
      },
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "TTS generation failed" },
      { status: 503 }
    );
  }
}
