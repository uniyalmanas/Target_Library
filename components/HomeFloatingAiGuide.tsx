"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { Bot, Mic, MicOff, Send, Sparkles, Volume2, VolumeX, X } from "lucide-react";

export type GuideLanguage = "hindi" | "hinglish";

export const HINGLISH_TOUR_SCRIPT =
  "Namaste! KaroPadhai India ka apna study library management app hai. " +
  "Ispe aap live seat matrix, double-shift clash control, zero percent Soundbox UPI fees, " +
  "instant digital receipts, aur zero-rupee WhatsApp reminders chala sakte hain — " +
  "saath hi aapki library ki branded website aur students ke liye free AI Study Hub bhi milta hai!";

export const HINDI_TOUR_SCRIPT =
  "नमस्ते! करोपढ़ाई में आपका स्वागत है — भारत का अपना स्टडी लाइब्रेरी मैनेजमेंट ऐप। " +
  "अब रजिस्टर और एक्सेल की टेंशन छोड़िए। करोपढ़ाई पर आप अपनी लाइब्रेरी की हर सीट का लाइव मैट्रिक्स देख सकते हैं, " +
  "डबल-शिफ्ट बिना क्लैश के चला सकते हैं, ज़ीरो परसेंट साउंडबॉक्स यूपीआई से फीस लेकर तुरंत डिजिटल रसीद दे सकते हैं, " +
  "और व्हाट्सएप रिमाइंडर, अपनी लाइब्रेरी वेबसाइट और स्टूडेंट्स के लिए फ्री एआई स्टडी हब भी पा सकते हैं!";

const QUICK_QUESTIONS: Record<GuideLanguage, string[]> = {
  hindi: [
    "नया स्टूडेंट एडमिट और सीट कैसे दें?",
    "डबल-शिफ्ट क्लैश कैसे रुकता है?",
    "व्हाट्सएप पर ₹0 फीस रिमाइंडर कैसे भेजें?",
    "खर्च और असली मुनाफा (Profit) कैसे देखें?",
  ],
  hinglish: [
    "Naya student admit & seat assign kaise kare?",
    "Double-shift clash kaise rukta hai?",
    "WhatsApp pe ₹0 fee reminder kaise bheje?",
    "Expenses aur Net Profit kaise dekhe?",
  ],
};

interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export function useHinglishVoiceover() {
  const [playing, setPlaying] = useState(false);
  const [loadingAudio, setLoadingAudio] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const cachedUrlsRef = useRef<Record<string, string>>({});

  const stop = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setPlaying(false);
  };

  const speakWithBrowserFallback = (text: string, language: GuideLanguage = "hinglish") => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      setPlaying(false);
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = language === "hindi" ? "hi-IN" : "en-IN";
    utterance.rate = 0.98;
    utterance.onend = () => setPlaying(false);
    utterance.onerror = () => setPlaying(false);
    setPlaying(true);
    window.speechSynthesis.speak(utterance);
  };

  const playText = async (textToSpeak: string, language: GuideLanguage = "hinglish") => {
    stop();
    setLoadingAudio(true);
    try {
      const res = await fetch("/api/public/guide", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "tts", text: textToSpeak, language }),
      });

      const contentType = res.headers.get("content-type") || "";
      if (res.ok && contentType.includes("audio/")) {
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const audio = new Audio(url);
        audioRef.current = audio;
        audio.onended = () => setPlaying(false);
        audio.onerror = () => setPlaying(false);
        setPlaying(true);
        await audio.play();
        return;
      }

      speakWithBrowserFallback(textToSpeak, language);
    } catch {
      speakWithBrowserFallback(textToSpeak, language);
    } finally {
      setLoadingAudio(false);
    }
  };

  const togglePlay = async (customText?: string, language: GuideLanguage = "hinglish") => {
    if (playing) {
      stop();
      return;
    }

    const defaultText = language === "hindi" ? HINDI_TOUR_SCRIPT : HINGLISH_TOUR_SCRIPT;
    const textToSpeak = customText || defaultText;
    const cacheKey = `${language}:${textToSpeak}`;

    if (!customText && cachedUrlsRef.current[cacheKey]) {
      const audio = new Audio(cachedUrlsRef.current[cacheKey]);
      audioRef.current = audio;
      audio.onended = () => setPlaying(false);
      audio.onerror = () => setPlaying(false);
      setPlaying(true);
      await audio.play().catch(() => speakWithBrowserFallback(textToSpeak, language));
      return;
    }

    setLoadingAudio(true);
    try {
      const res = await fetch("/api/public/guide", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "tts", text: textToSpeak, language }),
      });

      const contentType = res.headers.get("content-type") || "";
      if (res.ok && contentType.includes("audio/")) {
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        if (!customText) cachedUrlsRef.current[cacheKey] = url;
        const audio = new Audio(url);
        audioRef.current = audio;
        audio.onended = () => setPlaying(false);
        audio.onerror = () => setPlaying(false);
        setPlaying(true);
        await audio.play();
        return;
      }

      speakWithBrowserFallback(textToSpeak, language);
    } catch {
      speakWithBrowserFallback(textToSpeak, language);
    } finally {
      setLoadingAudio(false);
    }
  };

  return { playing, loadingAudio, togglePlay, playText, stop };
}

const GUIDE_WELCOMED_KEY = "karopadhai_guide_welcomed_v1";

export default function HomeFloatingAiGuide() {
  const [open, setOpen] = useState(false);
  const [language, setLanguage] = useState<GuideLanguage>("hindi");
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [listening, setListening] = useState(false);
  const [question, setQuestion] = useState("");
  const [asking, setAsking] = useState(false);
  const [messages, setMessages] = useState<Array<{ role: "user" | "ai"; text: string }>>(() => {
    if (typeof window === "undefined") return [];
    try {
      if (localStorage.getItem(GUIDE_WELCOMED_KEY) === "1") {
        return [];
      }
      localStorage.setItem(GUIDE_WELCOMED_KEY, "1");
    } catch {
      // ignore storage errors
    }
    return [
      {
        role: "ai",
        text: "नमस्ते! मैं करोपढ़ाई एआई गाइड हूँ। लाइब्रेरी चलाने के लिए माइक दबाकर हिंदी में बोलें या नीचे लिखकर पूछें!",
      },
    ];
  });

  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const { playing, loadingAudio, togglePlay, playText, stop } = useHinglishVoiceover();

  const handleAsk = async (promptText: string, forceSpeak = false) => {
    const clean = promptText.trim();
    if (clean.length < 3 || asking) return;
    setMessages((prev) => [...prev, { role: "user", text: clean }]);
    setQuestion("");
    setAsking(true);

    try {
      const res = await fetch("/api/public/guide", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "ask", question: clean, language }),
      });
      const json = (await res.json()) as { reply?: string; error?: string };
      const replyText =
        json.reply ||
        json.error ||
        (language === "hindi"
          ? "अभी जवाब लोड नहीं हो पाया। कृपया दोबारा पूछें।"
          : "Abhi jawab load nahi ho paya. Kripya dobara poochein.");

      setMessages((prev) => [...prev, { role: "ai", text: replyText }]);

      if (autoSpeak || forceSpeak) {
        void playText(replyText, language);
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          role: "ai",
          text:
            language === "hindi"
              ? "नेटवर्क समस्या है — कृपया थोड़ी देर बाद फिर पूछें।"
              : "Network error — kripya thodi der baad try karein.",
        },
      ]);
    } finally {
      setAsking(false);
    }
  };

  const handleToggleMic = () => {
    if (typeof window === "undefined") return;
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => BrowserSpeechRecognition;
      webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setMessages((prev) => [
        ...prev,
        {
          role: "ai",
          text:
            language === "hindi"
              ? "माइक वॉइस टाइपिंग इस ब्राउज़र में सपोर्ट नहीं है — कृपया नीचे टाइप करके पूछें।"
              : "Mic voice input is not supported in this browser — please type your question below.",
        },
      ]);
      return;
    }

    stop();
    const recognition = new SpeechRec();
    recognition.lang = language === "hindi" ? "hi-IN" : "en-IN";
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event) => {
      const spoken = event.results?.[0]?.[0]?.transcript?.trim() || "";
      setListening(false);
      if (spoken.length >= 2) {
        void handleAsk(spoken, true);
      }
    };
    recognition.onerror = () => setListening(false);
    recognition.onend = () => setListening(false);

    recognitionRef.current = recognition;
    setListening(true);
    recognition.start();
  };

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col items-end gap-3">
      {open && (
        <div className="w-[calc(100vw-2rem)] sm:w-[400px] rounded-3xl bg-card-bg border border-panel-border shadow-2xl overflow-hidden flex flex-col max-h-[80vh]">
          {/* Header */}
          <div className="px-5 py-4 bg-gradient-to-r from-rose-600 to-indigo-600 text-white flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-2xl bg-white/15 backdrop-blur-md flex items-center justify-center shrink-0">
                <Bot className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-black truncate">KaroPadhai AI Guide</div>
                <div className="text-[11px] text-white/85 truncate">
                  {language === "hindi" ? "हिंदी में बात करें (Librarian Help)" : "Talk in Hinglish (Librarian Help)"}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                stop();
                setOpen(false);
              }}
              aria-label="Close AI Guide"
              className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Language & Voice Controls Bar */}
          <div className="px-4 py-2.5 bg-input-bg border-b border-panel-border flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex p-0.5 rounded-xl bg-card-bg border border-panel-border text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setLanguage("hindi")}
                className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                  language === "hindi" ? "bg-rose-600 text-white" : "text-text-muted hover:text-foreground"
                }`}
              >
                हिन्दी
              </button>
              <button
                type="button"
                onClick={() => setLanguage("hinglish")}
                className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                  language === "hinglish" ? "bg-rose-600 text-white" : "text-text-muted hover:text-foreground"
                }`}
              >
                Hinglish
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setAutoSpeak((v) => !v)}
                className={`px-2.5 py-1 rounded-full text-[10px] font-bold border transition cursor-pointer ${
                  autoSpeak
                    ? "bg-emerald-500/12 border-emerald-500/30 text-emerald-700 dark:text-emerald-300"
                    : "bg-card-bg border-panel-border text-text-muted"
                }`}
              >
                {autoSpeak ? "Auto-Voice ON" : "Auto-Voice OFF"}
              </button>

              <button
                type="button"
                onClick={() => togglePlay(undefined, language)}
                disabled={loadingAudio}
                className="px-3 py-1 rounded-full bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60 transition"
              >
                {playing ? <VolumeX className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
                <span>{loadingAudio ? "..." : playing ? "Stop" : "Tour"}</span>
              </button>
            </div>
          </div>

          {/* Chat Messages */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {messages.length === 0 && !asking && (
              <div className="p-3 rounded-2xl bg-input-bg/70 border border-dashed border-panel-border text-xs text-text-muted text-center">
                {language === "hindi"
                  ? "माइक दबाकर हिंदी में बोलें या नीचे कोई सवाल चुनें।"
                  : "Tap the mic or pick a quick question below."}
              </div>
            )}
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`p-3 rounded-2xl text-xs leading-relaxed whitespace-pre-wrap ${
                  m.role === "user"
                    ? "bg-rose-600 text-white ml-8"
                    : "bg-input-bg border border-panel-border text-foreground mr-4"
                }`}
              >
                {m.text}
                {m.role === "ai" && (
                  <button
                    type="button"
                    onClick={() => togglePlay(m.text, language)}
                    className="mt-2 inline-flex items-center gap-1 text-[10px] font-bold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                  >
                    <Volume2 className="w-3 h-3" />
                    <span>{language === "hindi" ? "सुनें (Audio)" : "Suno (Audio)"}</span>
                  </button>
                )}
              </div>
            ))}
            {asking && (
              <div className="p-3 rounded-2xl bg-input-bg border border-panel-border text-xs text-text-muted mr-8">
                {language === "hindi" ? "जवाब तैयार हो रहा है…" : "Soch raha hoon…"}
              </div>
            )}
          </div>

          {/* Quick Questions */}
          <div className="px-4 pb-2 flex flex-wrap gap-1.5">
            {QUICK_QUESTIONS[language].map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => handleAsk(q)}
                className="px-2.5 py-1 rounded-lg bg-input-bg border border-panel-border hover:border-rose-500/40 text-[10px] font-semibold text-text-muted hover:text-foreground transition cursor-pointer text-left"
              >
                {q}
              </button>
            ))}
          </div>

          {/* Input + Hindi Mic */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleAsk(question);
            }}
            className="p-3 border-t border-panel-border flex items-center gap-2 bg-card-bg"
          >
            <button
              type="button"
              onClick={handleToggleMic}
              aria-label={listening ? "Stop listening" : "Speak in Hindi"}
              title={language === "hindi" ? "हिंदी में बोलकर पूछें" : "Speak in Hindi / Hinglish"}
              className={`w-9 h-9 rounded-xl flex items-center justify-center cursor-pointer transition shrink-0 ${
                listening
                  ? "bg-emerald-600 text-white animate-pulse"
                  : "bg-input-bg border border-panel-border text-foreground hover:border-rose-500/50"
              }`}
            >
              {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder={
                listening
                  ? language === "hindi"
                    ? "सुन रही हूँ… हिंदी में बोलें"
                    : "Listening… boliye"
                  : language === "hindi"
                  ? "माइक दबाएं या हिंदी में लिखें…"
                  : "Hinglish ya Hindi mein poochein…"
              }
              className="flex-1 bg-background border border-panel-border rounded-xl px-3 py-2 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-rose-500"
            />
            <button
              type="submit"
              disabled={asking || question.trim().length < 3}
              aria-label="Send question"
              className="w-9 h-9 rounded-xl bg-rose-600 hover:bg-rose-500 text-white flex items-center justify-center cursor-pointer disabled:opacity-50 shrink-0"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>

          <div className="px-4 py-2 bg-input-bg border-t border-panel-border flex items-center justify-between text-[10px] text-text-muted">
            <Link href="/l/demo-library" className="font-bold text-foreground hover:underline">
              Try Live Demo ↗
            </Link>
            <Link href="/signup" className="font-bold text-rose-600 dark:text-rose-400 hover:underline">
              Start 21-Day Trial →
            </Link>
          </div>
        </div>
      )}

      {/* Floating AI Button */}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label="Open KaroPadhai AI Librarian Guide"
        className="group flex items-center gap-2.5 pl-3.5 pr-4 py-3 rounded-full bg-gradient-to-r from-rose-600 to-indigo-600 hover:from-rose-500 hover:to-indigo-500 text-white shadow-xl shadow-rose-600/25 cursor-pointer transition-all hover:scale-[1.03]"
      >
        <div className="w-7 h-7 rounded-full bg-white/20 flex items-center justify-center">
          <Sparkles className="w-4 h-4" />
        </div>
        <span className="text-xs font-extrabold tracking-tight">
          {open ? "Close AI Help" : "AI सहायता (हिंदी)"}
        </span>
      </button>
    </div>
  );
}
