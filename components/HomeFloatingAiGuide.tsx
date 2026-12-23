"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { Bot, Send, Sparkles, Volume2, VolumeX, X } from "lucide-react";

export const HINGLISH_TOUR_SCRIPT =
  "Namaste! KaroPadhai mein aapka swagat hai — India ka apna study library management app. " +
  "Ab register aur Excel ki tension chhodiye. KaroPadhai pe aap apni library ki har seat ka live matrix dekh sakte hain, " +
  "morning aur evening double-shift bina clash ke manage kar sakte hain, aur zero percent Soundbox UPI QR se fees collect karke turant digital receipt de sakte hain. " +
  "Saath hi unlimited zero-rupee WhatsApp fee reminders, Door QR self-admission, expenses aur real net profit tracker, " +
  "aur aapki library ki apni branded website aur students ke liye free AI Study Hub bhi milta hai. " +
  "Aaj hi 21-day free trial shuru karein!";

const QUICK_QUESTIONS = [
  "Naya student admit & seat assign kaise kare?",
  "Double-shift clash kaise rukta hai?",
  "WhatsApp pe ₹0 fee reminder kaise bheje?",
  "Expenses aur Net Profit kaise dekhe?",
];

export function useHinglishVoiceover() {
  const [playing, setPlaying] = useState(false);
  const [loadingAudio, setLoadingAudio] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const cachedUrlRef = useRef<string | null>(null);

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

  const speakWithBrowserFallback = (text: string) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      setPlaying(false);
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "en-IN";
    utterance.rate = 0.98;
    utterance.onend = () => setPlaying(false);
    utterance.onerror = () => setPlaying(false);
    setPlaying(true);
    window.speechSynthesis.speak(utterance);
  };

  const togglePlay = async (customText?: string) => {
    if (playing) {
      stop();
      return;
    }

    const textToSpeak = customText || HINGLISH_TOUR_SCRIPT;

    // Reuse cached WAV for the main tour script
    if (!customText && cachedUrlRef.current) {
      const audio = new Audio(cachedUrlRef.current);
      audioRef.current = audio;
      audio.onended = () => setPlaying(false);
      audio.onerror = () => setPlaying(false);
      setPlaying(true);
      await audio.play().catch(() => speakWithBrowserFallback(textToSpeak));
      return;
    }

    setLoadingAudio(true);
    try {
      const res = await fetch("/api/public/guide", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "tts", text: textToSpeak }),
      });

      const contentType = res.headers.get("content-type") || "";
      if (res.ok && contentType.includes("audio/")) {
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        if (!customText) cachedUrlRef.current = url;
        const audio = new Audio(url);
        audioRef.current = audio;
        audio.onended = () => setPlaying(false);
        audio.onerror = () => setPlaying(false);
        setPlaying(true);
        await audio.play();
        return;
      }

      speakWithBrowserFallback(textToSpeak);
    } catch {
      speakWithBrowserFallback(textToSpeak);
    } finally {
      setLoadingAudio(false);
    }
  };

  return { playing, loadingAudio, togglePlay, stop };
}

export default function HomeFloatingAiGuide() {
  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState("");
  const [asking, setAsking] = useState(false);
  const [messages, setMessages] = useState<Array<{ role: "user" | "ai"; text: string }>>([
    {
      role: "ai",
      text: "Namaste! Main KaroPadhai AI Guide hoon. Library chalane ke liye koi bhi sawaal poochein — ya upar Hinglish Website Tour sunein!",
    },
  ]);

  const { playing, loadingAudio, togglePlay } = useHinglishVoiceover();

  const handleAsk = async (promptText: string) => {
    const clean = promptText.trim();
    if (clean.length < 3 || asking) return;
    setMessages((prev) => [...prev, { role: "user", text: clean }]);
    setQuestion("");
    setAsking(true);

    try {
      const res = await fetch("/api/public/guide", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "ask", question: clean }),
      });
      const json = (await res.json()) as { reply?: string; error?: string };
      setMessages((prev) => [
        ...prev,
        {
          role: "ai",
          text: json.reply || json.error || "Abhi jawab load nahi ho paya. Kripya dobara poochein.",
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        { role: "ai", text: "Network error — kripya thodi der baad try karein." },
      ]);
    } finally {
      setAsking(false);
    }
  };

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col items-end gap-3">
      {open && (
        <div className="w-[calc(100vw-2rem)] sm:w-[390px] rounded-3xl bg-card-bg border border-panel-border shadow-2xl overflow-hidden flex flex-col max-h-[78vh]">
          {/* Header */}
          <div className="px-5 py-4 bg-gradient-to-r from-rose-600 to-indigo-600 text-white flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-2xl bg-white/15 backdrop-blur-md flex items-center justify-center shrink-0">
                <Bot className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-black truncate">KaroPadhai AI Guide</div>
                <div className="text-[11px] text-white/85 truncate">
                  Librarian Help in Hinglish
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close AI Guide"
              className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Hinglish Tour Voiceover Bar */}
          <div className="px-4 py-3 bg-input-bg border-b border-panel-border flex items-center justify-between gap-2">
            <div className="text-xs font-bold text-foreground flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-rose-600" />
              <span>Website Tour (Hinglish Audio)</span>
            </div>
            <button
              type="button"
              onClick={() => togglePlay()}
              disabled={loadingAudio}
              className="px-3 py-1.5 rounded-full bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 transition"
            >
              {playing ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              <span>{loadingAudio ? "Loading..." : playing ? "Stop" : "Listen"}</span>
            </button>
          </div>

          {/* Chat Messages */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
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
                {m.role === "ai" && idx > 0 && (
                  <button
                    type="button"
                    onClick={() => togglePlay(m.text)}
                    className="mt-2 inline-flex items-center gap-1 text-[10px] font-bold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                  >
                    <Volume2 className="w-3 h-3" />
                    <span>Suno (Audio)</span>
                  </button>
                )}
              </div>
            ))}
            {asking && (
              <div className="p-3 rounded-2xl bg-input-bg border border-panel-border text-xs text-text-muted mr-8">
                Soch raha hoon…
              </div>
            )}
          </div>

          {/* Quick Questions */}
          <div className="px-4 pb-2 flex flex-wrap gap-1.5">
            {QUICK_QUESTIONS.map((q) => (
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

          {/* Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleAsk(question);
            }}
            className="p-3 border-t border-panel-border flex items-center gap-2 bg-card-bg"
          >
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Hinglish ya English mein poochein…"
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
          <Bot className="w-4 h-4" />
        </div>
        <span className="text-xs font-extrabold tracking-tight">
          {open ? "Close AI Help" : "AI Librarian Guide"}
        </span>
      </button>
    </div>
  );
}
