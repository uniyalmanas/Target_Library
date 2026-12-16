"use client";

import { useState, useRef, useEffect } from "react";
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
  "How to admit a family member?",
];

function extractTenantSlug(pathname: string): string | null {
  if (!pathname.startsWith("/l/")) return null;
  const parts = pathname.split("/");
  const slug = parts[2];
  if (!slug) return null;
  // Hide on public student/website/join/print pages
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
  const [messages, setMessages] = useState<Message[]>([
    {
      role: "assistant",
      content:
        "Hi! I'm your Library AI Assistant. Ask me about any seat, student, overdue fees, today's collections, or how to use any feature.",
    },
  ]);

  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isOpen]);

  // Reset conversation when switching libraries
  useEffect(() => {
    setMessages([
      {
        role: "assistant",
        content:
          "Hi! I'm your Library AI Assistant. Ask me about any seat, student, overdue fees, today's collections, or how to use any feature.",
      },
    ]);
  }, [slug]);

  if (!slug) return null;

  const sendMessage = async (textOverride?: string) => {
    const text = (textOverride ?? input).trim();
    if (!text || loading) return;

    const nextHistory = [...messages, { role: "user" as const, content: text }];
    setMessages(nextHistory);
    if (!textOverride) setInput("");
    setLoading(true);

    try {
      const session = getStoredSession();
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (session?.token) {
        headers["Authorization"] = `Bearer ${session.token}`;
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 20000);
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
      if (!res.ok) {
        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            content: `⚠️ ${data.error || "Could not reach AI Assistant right now."}`,
          },
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          { role: "assistant", content: data.reply || "No response." },
        ]);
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

  return (
    <div className="fixed bottom-4 left-4 z-40 print:hidden">
      {isOpen ? (
        <div className="w-[calc(100vw-2rem)] sm:w-96 h-[70vh] max-h-[540px] bg-card-bg border border-panel-border rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-in fade-in zoom-in-95">
          {/* Header */}
          <div className="px-4 py-3 bg-gradient-to-r from-rose-600 to-amber-600 text-white flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-lg">✨</span>
              <div className="min-w-0">
                <div className="text-xs font-extrabold tracking-tight truncate">
                  Library AI Assistant
                </div>
                <div className="text-[10px] text-white/80 truncate">
                  Live help for {slug}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="w-7 h-7 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-xs font-bold cursor-pointer transition"
              title="Close assistant"
            >
              ✕
            </button>
          </div>

          {/* Messages */}
          <div
            ref={scrollRef}
            className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-background/60"
          >
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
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
            className="p-2.5 border-t border-panel-border bg-card-bg flex items-center gap-2 shrink-0"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about a seat, student, or fees..."
              className="flex-1 bg-input-bg border border-input-border focus:border-rose-500 rounded-xl px-3 py-2 text-xs text-text-main placeholder-text-muted outline-none"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition cursor-pointer disabled:opacity-50"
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
