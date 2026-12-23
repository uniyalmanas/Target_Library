"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { usePathname } from "next/navigation";
import { getStoredSession } from "@/lib/auth";

interface Message {
  role: "user" | "assistant";
  content: string;
}

const QUICK_PROMPTS = [
  "Check any seat clashes or duplicates",
  "Who is most overdue right now?",
  "Today's cash vs UPI collection",
  "आज का कलेक्शन बताओ",
];

function extractTenantSlug(pathname: string): string | null {
  if (!pathname.startsWith("/l/")) return null;
  const parts = pathname.split("/");
  const slug = parts[2];
  if (!slug) return null;
  const sub = parts[3] || "";
  if (["website", "site", "student", "join", "print"].includes(sub)) {
    return null;
  }
  return decodeURIComponent(slug);
}

export default function LibraryAssistantWidget() {
  const pathname = usePathname() || "";
  const slug = extractTenantSlug(pathname);

  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [speechLang, setSpeechLang] = useState<"en-IN" | "hi-IN">("hi-IN");
  const [listening, setListening] = useState(false);
  const [speakingIdx, setSpeakingIdx] = useState<number | null>(null);
  const welcomeStorageKey = `karopadhai_desk_ai_welcomed_${slug}`;
  const [messages, setMessages] = useState<Message[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      if (localStorage.getItem(`karopadhai_desk_ai_welcomed_${slug}`) === "1") {
        return [];
      }
      localStorage.setItem(`karopadhai_desk_ai_welcomed_${slug}`, "1");
    } catch {
      // ignore
    }
    return [
      {
        role: "assistant",
        content:
          "Namaste! I'm your Library AI Assistant. Speak or type in English or Hindi about any seat, student, overdue fees, or collections.",
      },
    ];
  });

  const scrollRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const speakReqIdRef = useRef(0);
  const recognitionRef = useRef<any>(null);

  const stopAudio = useCallback(() => {
    speakReqIdRef.current += 1;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setSpeakingIdx(null);
  }, []);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isOpen]);

  useEffect(() => {
    let initial: Message[] = [];
    if (typeof window !== "undefined") {
      try {
        if (localStorage.getItem(welcomeStorageKey) !== "1") {
          localStorage.setItem(welcomeStorageKey, "1");
          initial = [
            {
              role: "assistant",
              content:
                "Namaste! I'm your Library AI Assistant. Speak or type in English or Hindi about any seat, student, overdue fees, or collections.",
            },
          ];
        }
      } catch {
        // ignore
      }
    }
    setMessages(initial);
    stopAudio();
  }, [slug, welcomeStorageKey, stopAudio]);

  useEffect(() => {
    return () => {
      stopAudio();
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {}
      }
    };
  }, [stopAudio]);

  const speakText = useCallback(
    async (text: string, msgIdx?: number) => {
      if (!slug) return;
      stopAudio();
      const reqId = speakReqIdRef.current;
      setSpeakingIdx(msgIdx ?? -1);

      try {
        const session = getStoredSession();
        const headers: Record<string, string> = { "Content-Type": "application/json" };
        if (session?.token) {
          headers["Authorization"] = `Bearer ${session.token}`;
        }

        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 25000);
        const res = await fetch("/api/assistant/tts", {
          method: "POST",
          headers,
          signal: controller.signal,
          body: JSON.stringify({ slug, text }),
        });
        clearTimeout(timer);

        if (!res.ok || reqId !== speakReqIdRef.current) {
          if (reqId === speakReqIdRef.current) setSpeakingIdx(null);
          return;
        }

        const blob = await res.blob();
        if (reqId !== speakReqIdRef.current) return;

        const url = URL.createObjectURL(blob);
        const audio = new Audio(url);
        audioRef.current = audio;
        audio.onended = () => {
          URL.revokeObjectURL(url);
          if (reqId === speakReqIdRef.current) setSpeakingIdx(null);
        };
        audio.onerror = () => {
          URL.revokeObjectURL(url);
          if (reqId === speakReqIdRef.current) setSpeakingIdx(null);
        };
        await audio.play();
      } catch {
        if (reqId === speakReqIdRef.current) setSpeakingIdx(null);
      }
    },
    [slug, stopAudio]
  );

  if (!slug) return null;

  const sendMessage = async (textOverride?: string, fromVoice = false) => {
    const text = (textOverride ?? input).trim();
    if (!text || loading) return;

    const nextHistory = [...messages, { role: "user" as const, content: text }];
    setMessages(nextHistory);
    if (!textOverride) setInput("");
    setLoading(true);
    stopAudio();

    try {
      const session = getStoredSession();
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (session?.token) {
        headers["Authorization"] = `Bearer ${session.token}`;
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 25000);
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers,
        signal: controller.signal,
        body: JSON.stringify({
          slug,
          message: text,
          history: messages.slice(-6),
        }),
      });
      clearTimeout(timer);

      const data = await res.json().catch(() => ({}));
      const replyText = !res.ok
        ? `⚠️ ${data.error || "Could not reach AI Assistant right now."}`
        : data.reply || "No response.";

      const replyIdx = nextHistory.length;
      setMessages([...nextHistory, { role: "assistant" as const, content: replyText }]);
      if (res.ok && (voiceEnabled || fromVoice)) {
        void speakText(replyText, replyIdx);
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: "⚠️ Network error. Please try again." },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const toggleMic = () => {
    if (typeof window === "undefined") return;
    if (listening && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {}
      setListening(false);
      return;
    }

    const SpeechRec =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: "⚠️ Voice input is supported in Chrome / Android / Edge browsers.",
        },
      ]);
      return;
    }

    stopAudio();
    const recognition = new SpeechRec();
    recognition.lang = speechLang;
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => setListening(true);
    recognition.onend = () => setListening(false);
    recognition.onerror = () => setListening(false);
    recognition.onresult = (event: any) => {
      const transcript = event?.results?.[0]?.[0]?.transcript?.trim();
      if (transcript) {
        void sendMessage(transcript, true);
      }
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      setListening(false);
    }
  };

  return (
    <div className="fixed bottom-4 left-4 z-40 print:hidden">
      {isOpen ? (
        <div className="w-[calc(100vw-2rem)] sm:w-96 h-[72vh] max-h-[560px] bg-card-bg border border-panel-border rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-in fade-in zoom-in-95">
          {/* Header */}
          <div className="px-4 py-3 bg-gradient-to-r from-rose-600 to-amber-600 text-white flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-lg">✨</span>
              <div className="min-w-0">
                <div className="text-xs font-extrabold tracking-tight truncate">
                  Library AI Assistant
                </div>
                <div className="text-[10px] text-white/80 truncate">
                  English &amp; Hindi Voice • {slug}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setSpeechLang((l) => (l === "hi-IN" ? "en-IN" : "hi-IN"))}
                className="px-2 py-1 rounded-full bg-white/15 hover:bg-white/25 text-[10px] font-bold cursor-pointer transition"
                title="Switch voice recognition language (Hindi / English)"
              >
                {speechLang === "hi-IN" ? "HI/EN" : "EN"}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (voiceEnabled) stopAudio();
                  setVoiceEnabled((v) => !v);
                }}
                className="w-7 h-7 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-xs cursor-pointer transition"
                title={voiceEnabled ? "Auto-voice ON (click to mute)" : "Auto-voice OFF"}
              >
                {voiceEnabled ? "🔊" : "🔇"}
              </button>
              <button
                type="button"
                onClick={() => {
                  stopAudio();
                  setIsOpen(false);
                }}
                className="w-7 h-7 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-xs font-bold cursor-pointer transition"
                title="Close assistant"
              >
                ✕
              </button>
            </div>
          </div>

          {/* Messages */}
          <div
            ref={scrollRef}
            className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-background/60"
          >
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`flex flex-col ${m.role === "user" ? "items-end" : "items-start"}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                    m.role === "user"
                      ? "bg-rose-600 text-white rounded-br-sm"
                      : "bg-card-bg border border-panel-border text-text-main rounded-bl-sm shadow-xs"
                  }`}
                >
                  {m.content}
                </div>
                {m.role === "assistant" && idx > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      speakingIdx === idx ? stopAudio() : speakText(m.content, idx)
                    }
                    className="mt-1 text-[10px] font-semibold text-text-muted hover:text-rose-600 flex items-center gap-1 cursor-pointer"
                  >
                    <span>{speakingIdx === idx ? "⏹️ Playing / Stop" : "🔊 Listen (AI Voice)"}</span>
                  </button>
                )}
              </div>
            ))}
            {loading && (
              <div className="flex justify-start">
                <div className="bg-card-bg border border-panel-border text-text-muted rounded-2xl rounded-bl-sm px-3.5 py-2 text-xs animate-pulse">
                  Checking live library data...
                </div>
              </div>
            )}
          </div>

          {/* Quick Prompts */}
          {messages.length <= 2 && !loading && (
            <div className="px-3 py-2 border-t border-panel-border bg-panel-bg/60 flex flex-wrap gap-1.5 shrink-0">
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => sendMessage(q)}
                  className="text-[10px] font-semibold px-2.5 py-1 rounded-full bg-card-bg border border-panel-border hover:border-rose-500/40 text-text-main transition cursor-pointer"
                >
                  {q}
                </button>
              ))}
            </div>
          )}

          {/* Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
            className="p-2.5 border-t border-panel-border bg-card-bg flex items-center gap-1.5 shrink-0"
          >
            <button
              type="button"
              onClick={toggleMic}
              disabled={loading}
              className={`w-9 h-9 rounded-xl flex items-center justify-center text-sm transition cursor-pointer shrink-0 ${
                listening
                  ? "bg-rose-600 text-white animate-pulse"
                  : "bg-panel-bg border border-panel-border hover:border-rose-500 text-text-main"
              }`}
              title={listening ? "Listening... tap to stop" : `Speak in ${speechLang === "hi-IN" ? "Hindi / English" : "English"}`}
            >
              🎙️
            </button>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={listening ? "Listening..." : "Ask in English or Hindi..."}
              className="flex-1 min-w-0 bg-input-bg border border-input-border focus:border-rose-500 rounded-xl px-3 py-2 text-xs text-text-main placeholder-text-muted outline-none"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition cursor-pointer disabled:opacity-50 shrink-0"
            >
              Send
            </button>
          </form>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          aria-label="Open Library AI Assistant"
          className="w-11 h-11 rounded-full bg-gradient-to-r from-rose-600 to-amber-600 hover:from-rose-500 hover:to-amber-500 text-white shadow-lg shadow-rose-600/25 transition-all hover:-translate-y-0.5 flex items-center justify-center cursor-pointer"
          title="Library AI Assistant"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            fill="currentColor"
            className="w-5 h-5"
            aria-hidden="true"
          >
            <path d="M9.813 15.904 9 18.75l-.813-2.846a4.5 4.5 0 0 0-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 0 0 3.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 0 0 3.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 0 0-3.09 3.09ZM18.259 8.715 18 9.75l-.259-1.035a3.375 3.375 0 0 0-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 0 0 2.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 0 0 2.456 2.456L21.75 6l-1.035.259a3.375 3.375 0 0 0-2.456 2.456ZM16.894 20.567 16.5 21.75l-.394-1.183a2.25 2.25 0 0 0-1.423-1.423L13.5 18.75l1.183-.394a2.25 2.25 0 0 0 1.423-1.423l.394-1.183.394 1.183a2.25 2.25 0 0 0 1.423 1.423l1.183.394-1.183.394a2.25 2.25 0 0 0-1.423 1.423Z" />
          </svg>
        </button>
      )}
    </div>
  );
}
