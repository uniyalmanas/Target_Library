import { NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { checkRateLimit, getClientIp, recordFailedAttempt } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const HINDI_OVERVIEW_SCRIPT =
  "नमस्ते! करोपढ़ाई में आपका स्वागत है — भारत का अपना स्टडी लाइब्रेरी मैनेजमेंट ऐप। " +
  "अब रजिस्टर और एक्सेल की टेंशन छोड़िए। करोपढ़ाई पर आप अपनी लाइब्रेरी की हर सीट का लाइव मैट्रिक्स देख सकते हैं, " +
  "डबल-शिफ्ट बिना क्लैश के चला सकते हैं, ज़ीरो परसेंट साउंडबॉक्स यूपीआई से फीस लेकर तुरंत डिजिटल रसीद दे सकते हैं, " +
  "और व्हाट्सएप रिमाइंडर, अपनी लाइब्रेरी वेबसाइट और स्टूडेंट्स के लिए फ्री एआई स्टडी हब भी पा सकते हैं!";

const HINGLISH_OVERVIEW_SCRIPT =
  "Namaste! KaroPadhai India ka apna study library management app hai. " +
  "Ispe aap live seat matrix, double-shift clash control, zero percent Soundbox UPI fees, " +
  "instant digital receipts, aur zero-rupee WhatsApp reminders chala sakte hain — " +
  "saath hi aapki library ki branded website aur students ke liye free AI Study Hub bhi milta hai!";

function pcmL16ToWav(pcmBuffer: Buffer, sampleRate = 24000, channels = 1): Buffer {
  const byteRate = sampleRate * channels * 2;
  const blockAlign = channels * 2;
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + pcmBuffer.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(pcmBuffer.length, 40);
  return Buffer.concat([header, pcmBuffer]);
}

function buildDeterministicGuideReply(question: string, language: "hindi" | "hinglish"): string {
  const q = question.toLowerCase();
  const isHindi = language === "hindi";

  if (q.includes("admit") || q.includes("seat") || q.includes("student") || q.includes("receipt") || q.includes("सीट") || q.includes("एडमिट")) {
    return isHindi
      ? "नया स्टूडेंट एडमिट करना बहुत आसान है:\n" +
          "1. अपने लाइब्रेरी डेस्क (/l/your-slug) पर किसी भी हरी (खाली) सीट पर क्लिक करें।\n" +
          "2. स्टूडेंट का नाम, 10 अंकों का मोबाइल नंबर, शिफ्ट और फीस भरें।\n" +
          "3. कैश या साउंडबॉक्स यूपीआई चुनकर सेव करें — डिजिटल रसीद और क्यूआर पास तुरंत बन जाएगा!"
      : "Naya student admit karna bahut simple hai:\n" +
          "1. Apne library desk (/l/your-slug) par kisi bhi green (Free) seat par click karein.\n" +
          "2. Student ka naam, 10-digit phone, shift (Full Day / Morning / Evening), aur fees bharein.\n" +
          "3. Cash ya Soundbox UPI select karke save karein — digital receipt aur QR pass turant ban jayega!";
  }
  if (q.includes("whatsapp") || q.includes("reminder") || q.includes("due") || q.includes("overdue") || q.includes("व्हाट्सएप") || q.includes("फीस")) {
    return isHindi
      ? "व्हाट्सएप पर फीस रिमाइंडर भेजने के लिए:\n" +
          "1. डेस्क के 'Due Fees' टैब में जाएं — वहां सभी बकाया स्टूडेंट्स दिखते हैं।\n" +
          "2. 'Remind Queue' या यूपीआई क्यूआर बटन दबाकर अपने व्हाट्सएप से ₹0 में रिमाइंडर भेज सकते हैं।"
      : "WhatsApp fee reminder bhejne ke liye:\n" +
          "1. Desk ke 'Due Fees' tab mein jaayein — wahan 1-3d, 4-7d aur 7+d overdue students dikhte hain.\n" +
          "2. 'Remind Queue' ya UPI QR button dabakar apne khud ke WhatsApp number se ₹0 mein pre-filled reminder + QR pass bhej sakte hain.";
  }
  if (q.includes("shift") || q.includes("clash") || q.includes("double") || q.includes("शिफ्ट")) {
    return isHindi
      ? "डबल-शिफ्ट क्लैश अपने आप रुकता है:\n" +
          "• एक ही सीट पर अलग-अलग समय वाले दो स्टूडेंट्स (जैसे सुबह और शाम) रख सकते हैं।\n" +
          "• अगर समय टकराता है या सीट फुल-डे बुक है, तो करोपढ़ाई खुद अलर्ट देकर बुकिंग रोक देता है।"
      : "Double-shift clash prevention automatic hai:\n" +
          "• Ek hi seat par aap alag-alag timing wale do students (jaise Morning aur Evening) assign kar sakte hain.\n" +
          "• Agar timing overlap hogi ya seat Full Day booked hai, toh KaroPadhai khud alert dekar booking rok deta hai.";
  }
  if (q.includes("profit") || q.includes("expense") || q.includes("upi") || q.includes("kharcha") || q.includes("मुनाफा") || q.includes("खर्च")) {
    return isHindi
      ? "कलेक्शन और नेट प्रॉफिट देखने के लिए:\n" +
          "• 'Collections' टैब में आज और पूरे महीने का कैश और यूपीआई हिसाब मिलता है।\n" +
          "• 'Expenses' टैब में किराया, बिजली, वाई-फाई और सैलरी जोड़ें — ओनर लॉगिन में आपको असली नेट मुनाफा दिखेगा।"
      : "Collections aur Net Profit dekhne ke liye:\n" +
          "• 'Collections' tab mein aaj aur poore mahine ka Cash vs. Soundbox UPI breakup milta hai.\n" +
          "• 'Expenses' tab mein rent, bijli, Wi-Fi aur staff salary add karein — Owner login mein aapko exact Net In-Hand Profit dikhega.";
  }
  return isHindi
    ? "करोपढ़ाई से आप अपनी पूरी स्टडी लाइब्रेरी 3 मिनट में डिजिटल कर सकते हैं:\n" +
        "• लाइव सीट मैट्रिक्स और डबल-शिफ्ट कंट्रोल।\n" +
        "• 0% साउंडबॉक्स यूपीआई फीस, डिजिटल रसीद और ₹0 व्हाट्सएप रिमाइंडर।\n" +
        "• आपकी अपनी वेबसाइट और स्टूडेंट्स के लिए फ्री एआई स्टडी हब। आप /l/demo-library पर लाइव डेमो देख सकते हैं!"
    : "KaroPadhai se aap apni poori study library 3 minute mein digital kar sakte hain:\n" +
        "• Live Seat Matrix: Har seat ka real-time status aur double-shift clash check.\n" +
        "• Fees & Receipts: 0% Soundbox UPI QR, printable receipts aur ₹0 WhatsApp reminders.\n" +
        "• Branded Website + AI Study Hub: Aapki library ka apna *.karopadhai.com page aur students ke liye free AI quizzes.\n" +
        "Aap /l/demo-library par jaakar abhi live demo chala kar dekh sakte hain!";
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      mode?: string;
      question?: string;
      text?: string;
      language?: string;
    };

    const mode = body.mode;
    const language: "hindi" | "hinglish" = body.language === "hindi" ? "hindi" : "hinglish";
    if (mode !== "tts" && mode !== "ask") {
      return NextResponse.json({ error: "Invalid mode. Use 'tts' or 'ask'." }, { status: 400 });
    }

    const ip = getClientIp(req);
    const rateKey = `public_guide:${ip}`;
    const rate = checkRateLimit(rateKey, {
      windowMs: 15 * 60 * 1000,
      maxAttempts: 20,
      lockoutDurationMs: 15 * 60 * 1000,
    });
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many requests. Please wait a few minutes." },
        { status: 429 }
      );
    }

    const apiKey = process.env.GEMINI_API_KEY;

    if (mode === "tts") {
      const defaultScript = language === "hindi" ? HINDI_OVERVIEW_SCRIPT : HINGLISH_OVERVIEW_SCRIPT;
      const speechText = (body.text || defaultScript)
        .replace(/\*\*/g, "")
        .replace(/[`#_~]/g, "")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 900);

      recordFailedAttempt(rateKey, {
        windowMs: 15 * 60 * 1000,
        maxAttempts: 20,
        lockoutDurationMs: 15 * 60 * 1000,
      });

      if (!apiKey) {
        return NextResponse.json({
          fallbackText: speechText,
          audioAvailable: false,
        });
      }

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { apiVersion: "v1beta", timeout: 22000 },
      });

      for (const ttsModel of ["gemini-3.1-flash-tts-preview", "gemini-2.5-flash-preview-tts"]) {
        try {
          const response = await Promise.race([
            ai.models.generateContent({
              model: ttsModel,
              contents:
                language === "hindi"
                  ? `Speak this warmly, clearly, and naturally in conversational Indian Hindi: ${speechText}`
                  : `Speak this warmly, clearly, and enthusiastically in natural Indian Hinglish: ${speechText}`,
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

          const parts = response.candidates?.[0]?.content?.parts || [];
          const audioPart = parts.find(
            (p) => (p as { inlineData?: { data?: string; mimeType?: string } }).inlineData?.data
          ) as { inlineData?: { data?: string; mimeType?: string } } | undefined;

          const inlineData = audioPart?.inlineData;
          if (inlineData?.data) {
            const rawBuffer = Buffer.from(inlineData.data, "base64");
            const mime = (inlineData.mimeType || "audio/L16").toLowerCase();
            const wavBuffer = mime.includes("wav") ? rawBuffer : pcmL16ToWav(rawBuffer, 24000, 1);

            return new NextResponse(new Uint8Array(wavBuffer), {
              status: 200,
              headers: {
                "Content-Type": "audio/wav",
                "Cache-Control": "public, max-age=300",
              },
            });
          }
        } catch {
          // Try fallback TTS model
        }
      }

      return NextResponse.json({
        fallbackText: speechText,
        audioAvailable: false,
      });
    }

    // mode === "ask"
    const question = (body.question || "").trim().slice(0, 500);
    if (question.length < 3) {
      return NextResponse.json(
        { error: "Please enter a question (at least 3 characters)." },
        { status: 400 }
      );
    }

    recordFailedAttempt(rateKey, {
      windowMs: 15 * 60 * 1000,
      maxAttempts: 20,
      lockoutDurationMs: 15 * 60 * 1000,
    });

    // Fast-path (<5ms) for common librarian how-to questions
    const qLower = question.toLowerCase();
    if (
      qLower.includes("admit") ||
      qLower.includes("whatsapp") ||
      qLower.includes("clash") ||
      qLower.includes("profit") ||
      qLower.includes("expense") ||
      qLower.includes("सीट") ||
      qLower.includes("व्हाट्सएप") ||
      qLower.includes("शिफ्ट") ||
      qLower.includes("मुनाफा")
    ) {
      return NextResponse.json({
        reply: buildDeterministicGuideReply(question, language),
        model: "hinglish-guide-instant",
      });
    }

    if (!apiKey) {
      return NextResponse.json({
        reply: buildDeterministicGuideReply(question, language),
        model: "hinglish-guide-fallback",
      });
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { apiVersion: "v1beta", timeout: 5500 },
    });

    const languageDirective =
      language === "hindi"
        ? "Always reply in warm, simple, conversational Hindi (Devanagari script) so any Indian librarian can easily understand and listen."
        : "Always reply in warm, clear Hinglish (Hindi + simple English words) using short, practical bullet points.";

    const systemInstruction = `You are the friendly KaroPadhai AI Assistant on karopadhai.com helping Indian study library owners and librarians operate KaroPadhai.
${languageDirective}
Key KaroPadhai capabilities you can explain:
- Live Seat Matrix (20–500+ seats, Green=Free, Full Day, Half Day Morning/Evening with automatic double-shift clash prevention).
- Admitting a student: Click a free seat on Desk -> enter name, 10-digit phone, shift, Cash or Soundbox UPI -> instant digital receipt & QR pass.
- Due Fees & ₹0 WhatsApp Reminders: 'Due Fees' tab flags 1-3d, 4-7d, 7+d overdue students; send pre-filled WhatsApp reminders + dynamic UPI QR straight from owner's WhatsApp.
- Door QR Self-Admission: Walk-in students scan QR, pay via UPI, enter UTR; desk hears an alert chime and approves in 1 click.
- Expenses & Real Net Profit: Log rent, electricity, Wi-Fi, salary; Owner login sees exact Net In-Hand Profit.
- Branded Website & Free Student AI Study Hub: Every library gets a *.karopadhai.com website and students get free AI quizzes, doubt solver, focus timer, and leaderboard at /student.
- Live Demo: Visitors can try everything immediately at /l/demo-library or start a 21-day free trial at /signup.`;

    for (const model of ["gemini-3.5-flash-lite", "gemini-flash-lite-latest", "gemini-3.8-flash"]) {
      try {
        const res = await Promise.race([
          ai.models.generateContent({
            model,
            contents: question,
            config: {
              systemInstruction,
              temperature: 0.25,
              maxOutputTokens: 320,
            },
          }),
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error(`${model} timed out`)), 4500)
          ),
        ]);
        const text = res.text?.trim();
        if (text) {
          return NextResponse.json({ reply: text, model });
        }
      } catch {
        // try next model
      }
    }

    return NextResponse.json({
      reply: buildDeterministicGuideReply(question, language),
      model: "hinglish-guide-fallback",
    });
  } catch (err: unknown) {
    console.error("POST /api/public/guide error:", err);
    return NextResponse.json(
      { error: "Could not process request right now." },
      { status: 500 }
    );
  }
}
