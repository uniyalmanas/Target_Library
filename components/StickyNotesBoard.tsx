"use client";

import { useState, useEffect, useCallback } from "react";

export interface LibraryStickyNote {
  id: string;
  student_id: number | null;
  student_name: string | null;
  seat_number: string | null;
  note_text: string;
  color: "amber" | "sky" | "rose" | "emerald";
  is_resolved: boolean;
  created_by: string | null;
  created_at: string;
}

const COLOR_STYLES: Record<
  LibraryStickyNote["color"],
  { card: string; badge: string; dot: string; label: string }
> = {
  amber: {
    card: "bg-amber-50/90 dark:bg-amber-950/30 border-amber-300 dark:border-amber-700/60",
    badge: "bg-amber-200/80 text-amber-950 dark:bg-amber-500/20 dark:text-amber-300",
    dot: "bg-amber-400",
    label: "Yellow",
  },
  sky: {
    card: "bg-sky-50/90 dark:bg-sky-950/30 border-sky-300 dark:border-sky-700/60",
    badge: "bg-sky-200/80 text-sky-950 dark:bg-sky-500/20 dark:text-sky-300",
    dot: "bg-sky-400",
    label: "Blue",
  },
  rose: {
    card: "bg-rose-50/90 dark:bg-rose-950/30 border-rose-300 dark:border-rose-700/60",
    badge: "bg-rose-200/80 text-rose-950 dark:bg-rose-500/20 dark:text-rose-300",
    dot: "bg-rose-400",
    label: "Urgent",
  },
  emerald: {
    card: "bg-emerald-50/90 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-700/60",
    badge: "bg-emerald-200/80 text-emerald-950 dark:bg-emerald-500/20 dark:text-emerald-300",
    dot: "bg-emerald-400",
    label: "Green",
  },
};

export default function StickyNotesBoard({ slug }: { slug: string }) {
  const [isOpen, setIsOpen] = useState(false);
  const [notes, setNotes] = useState<LibraryStickyNote[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tableMissing, setTableMissing] = useState(false);
  const [filter, setFilter] = useState<"open" | "resolved" | "all">("open");
  const [search, setSearch] = useState("");

  // New note form
  const [studentId, setStudentId] = useState("");
  const [studentName, setStudentName] = useState("");
  const [seatNumber, setSeatNumber] = useState("");
  const [noteText, setNoteText] = useState("");
  const [color, setColor] = useState<LibraryStickyNote["color"]>("amber");

  const storageKey = `sticky_notes_fallback_${slug || "default"}`;

  const readLocalNotes = useCallback((): LibraryStickyNote[] => {
    try {
      const raw = localStorage.getItem(storageKey);
      return raw ? (JSON.parse(raw) as LibraryStickyNote[]) : [];
    } catch {
      return [];
    }
  }, [storageKey]);

  const writeLocalNotes = useCallback(
    (next: LibraryStickyNote[]) => {
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
    },
    [storageKey]
  );

  const isTableMissingResponse = (data: { code?: string; error?: string }) =>
    data.code === "NOTES_TABLE_MISSING" ||
    Boolean(data.error && data.error.includes("library_notes"));

  const queryNotesApi = useCallback(async (): Promise<{
    notes: LibraryStickyNote[];
    tableMissing: boolean;
  }> => {
    const res = await fetch(`/api/notes?slug=${encodeURIComponent(slug)}`, {
      cache: "no-store",
    });
    const data = await res.json();
    if (!res.ok) {
      if (isTableMissingResponse(data)) {
        return { notes: readLocalNotes(), tableMissing: true };
      }
      throw new Error(data.error || "Failed to load sticky notes");
    }
    return { notes: data.notes || [], tableMissing: false };
  }, [slug, readLocalNotes]);

  const fetchNotes = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await queryNotesApi();
      setTableMissing(result.tableMissing);
      setNotes(result.notes);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load sticky notes");
    } finally {
      setLoading(false);
    }
  }, [queryNotesApi]);

  useEffect(() => {
    let active = true;
    queryNotesApi()
      .then((result) => {
        if (!active) return;
        setTableMissing(result.tableMissing);
        setNotes(result.notes);
      })
      .catch((err: unknown) => {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load sticky notes");
        }
      });
    return () => {
      active = false;
    };
  }, [queryNotesApi]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen]);

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteText.trim()) return;
    setSaving(true);
    setError(null);

    if (tableMissing) {
      const localNote: LibraryStickyNote = {
        id: `local-${Date.now()}`,
        student_id: studentId.trim() ? Number(studentId.trim()) : null,
        student_name: studentName.trim() || null,
        seat_number: seatNumber.trim() || null,
        note_text: noteText.trim(),
        color,
        is_resolved: false,
        created_by: "Local",
        created_at: new Date().toISOString(),
      };
      const next = [localNote, ...notes];
      setNotes(next);
      writeLocalNotes(next);
      setStudentId("");
      setStudentName("");
      setSeatNumber("");
      setNoteText("");
      setSaving(false);
      return;
    }

    try {
      const res = await fetch("/api/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug,
          student_id: studentId.trim() || null,
          student_name: studentName.trim() || null,
          seat_number: seatNumber.trim() || null,
          note_text: noteText.trim(),
          color,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save note");
      if (data.note) {
        setNotes((prev) => [data.note, ...prev]);
      }
      setStudentId("");
      setStudentName("");
      setSeatNumber("");
      setNoteText("");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to save note");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleResolved = async (note: LibraryStickyNote) => {
    if (tableMissing) {
      const next = notes.map((n) =>
        n.id === note.id ? { ...n, is_resolved: !note.is_resolved } : n
      );
      setNotes(next);
      writeLocalNotes(next);
      return;
    }

    try {
      const res = await fetch("/api/notes", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug,
          id: note.id,
          is_resolved: !note.is_resolved,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update note");
      setNotes((prev) =>
        prev.map((n) => (n.id === note.id ? { ...n, is_resolved: !note.is_resolved } : n))
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to update note");
    }
  };

  const handleDelete = async (id: string) => {
    if (tableMissing) {
      const next = notes.filter((n) => n.id !== id);
      setNotes(next);
      writeLocalNotes(next);
      return;
    }

    try {
      const res = await fetch(
        `/api/notes?slug=${encodeURIComponent(slug)}&id=${encodeURIComponent(id)}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to delete note");
      setNotes((prev) => prev.filter((n) => n.id !== id));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to delete note");
    }
  };

  const openCount = notes.filter((n) => !n.is_resolved).length;
  const visibleNotes = notes.filter((n) => {
    if (filter === "open" && n.is_resolved) return false;
    if (filter === "resolved" && !n.is_resolved) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase().trim();
    return (
      n.note_text.toLowerCase().includes(q) ||
      (n.student_name && n.student_name.toLowerCase().includes(q)) ||
      (n.student_id !== null && String(n.student_id).includes(q)) ||
      (n.seat_number && n.seat_number.toLowerCase().includes(q))
    );
  });

  return (
    <>
      {/* Floating Sticky Notes Trigger Button (Compact Icon) */}
      <button
        type="button"
        onClick={() => {
          const next = !isOpen;
          setIsOpen(next);
          if (next) fetchNotes();
        }}
        className="fixed bottom-4 right-4 z-50 flex items-center justify-center w-11 h-11 rounded-2xl bg-amber-400 hover:bg-amber-300 text-amber-950 shadow-lg border border-amber-500/60 transition active:scale-95 cursor-pointer"
        title={isOpen ? "Close Sticky Notes" : "Sticky Notes"}
        aria-label={isOpen ? "Close Sticky Notes" : "Open Librarian Sticky Notes"}
      >
        <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M15.5 3H5a2 2 0 0 0-2 2v14c0 1.1.9 2 2 2h14a2 2 0 0 0 2-2V8.5L15.5 3Z" />
          <path d="M15 3v6h6" />
          <path d="M8 13h8" />
          <path d="M8 17h5" />
        </svg>
        {openCount > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 flex items-center justify-center rounded-full bg-rose-600 text-white text-[10px] font-black leading-none shadow-sm">
            {openCount}
          </span>
        )}
      </button>

      {/* Compact Floating Sticky Notes Popover */}
      {isOpen && (
        <>
          <div
            className="fixed inset-0 z-40 bg-black/20"
            onClick={() => setIsOpen(false)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-label="Librarian Sticky Notes"
            className="fixed bottom-14 right-4 z-50 w-[calc(100vw-2rem)] sm:w-[420px] md:w-[460px] h-[540px] max-h-[78vh] bg-card-bg border border-panel-border rounded-2xl flex flex-col shadow-2xl overflow-hidden"
          >
            {/* Header */}
            <div className="px-3 py-2.5 border-b border-panel-border flex items-center justify-between gap-2">
              <h3 className="font-extrabold text-xs text-foreground flex items-center gap-1.5">
                <span>📝</span> Sticky Notes
              </h3>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="px-2 py-1 rounded-lg border border-panel-border text-[11px] font-bold text-text-muted hover:text-foreground cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Add New Sticky Note Form */}
            <form
              onSubmit={handleAddNote}
              className="p-2.5 border-b border-panel-border bg-neutral-500/5 space-y-2"
            >
              <div className="grid grid-cols-3 gap-1.5">
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="ID (35)"
                  value={studentId}
                  onChange={(e) => setStudentId(e.target.value.replace(/\D/g, ""))}
                  className="bg-background border border-panel-border rounded-lg px-2 py-1 text-[11px] font-mono focus:outline-none focus:ring-1 focus:ring-amber-400"
                />
                <input
                  type="text"
                  placeholder="Name"
                  value={studentName}
                  onChange={(e) => setStudentName(e.target.value)}
                  className="bg-background border border-panel-border rounded-lg px-2 py-1 text-[11px] focus:outline-none focus:ring-1 focus:ring-amber-400"
                />
                <input
                  type="text"
                  placeholder="Seat"
                  value={seatNumber}
                  onChange={(e) => setSeatNumber(e.target.value)}
                  className="bg-background border border-panel-border rounded-lg px-2 py-1 text-[11px] focus:outline-none focus:ring-1 focus:ring-amber-400"
                />
              </div>

              <textarea
                rows={2}
                required
                placeholder="Write a quick note..."
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                className="w-full bg-background border border-panel-border rounded-lg px-2.5 py-1.5 text-[11px] focus:outline-none focus:ring-1 focus:ring-amber-400 resize-none"
              />

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  {(Object.keys(COLOR_STYLES) as LibraryStickyNote["color"][]).map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setColor(c)}
                      title={COLOR_STYLES[c].label}
                      className={`w-4 h-4 rounded-full ${COLOR_STYLES[c].dot} cursor-pointer transition ${
                        color === c ? "ring-2 ring-offset-1 ring-foreground scale-110" : "opacity-60 hover:opacity-100"
                      }`}
                    />
                  ))}
                </div>

                <button
                  type="submit"
                  disabled={saving || !noteText.trim()}
                  className="px-3 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-amber-950 font-extrabold text-[11px] shadow-xs transition disabled:opacity-50 cursor-pointer"
                >
                  {saving ? "Pinning..." : "+ Pin"}
                </button>
              </div>
            </form>

            {/* Filter & Search Bar */}
            <div className="px-2.5 py-1.5 border-b border-panel-border flex items-center justify-between gap-2">
              <div className="flex gap-1">
                {(["open", "resolved", "all"] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setFilter(tab)}
                    className={`px-2 py-0.5 rounded-md text-[10px] font-bold capitalize cursor-pointer transition ${
                      filter === tab
                        ? "bg-foreground text-background"
                        : "text-text-muted hover:text-foreground"
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>
              <input
                type="text"
                placeholder="Search..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-28 bg-background border border-panel-border rounded-md px-2 py-0.5 text-[10px] focus:outline-none focus:ring-1 focus:ring-amber-400"
              />
            </div>

            {/* Notes List */}
            <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
              {tableMissing && (
                <div className="p-2 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-[10px] font-medium leading-snug">
                  Database table <code>library_notes</code> not created yet (saved locally in this browser). Run <code>supabase/CREATE_LIBRARY_NOTES.sql</code> in Supabase to sync across staff.
                </div>
              )}

              {error && (
                <div className="p-2 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-[11px] font-semibold">
                  {error}
                </div>
              )}

              {loading ? (
                <p className="text-center text-[11px] text-text-muted py-5 animate-pulse">
                  Loading sticky notes...
                </p>
              ) : visibleNotes.length === 0 ? (
                <div className="text-center py-6 space-y-0.5">
                  <p className="text-xs font-bold text-text-muted">No sticky notes</p>
                  <p className="text-[10px] text-text-muted">
                    Pin a quick note above.
                  </p>
                </div>
              ) : (
                visibleNotes.map((note) => {
                  const style = COLOR_STYLES[note.color] || COLOR_STYLES.amber;
                  return (
                    <div
                      key={note.id}
                      className={`p-2.5 rounded-xl border shadow-2xs space-y-1.5 transition ${
                        style.card
                      } ${note.is_resolved ? "opacity-60" : ""}`}
                    >
                      {(note.student_id !== null || note.student_name || note.seat_number) && (
                        <div className="flex flex-wrap items-center gap-1">
                          {note.student_id !== null && (
                            <span className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-extrabold ${style.badge}`}>
                              #{note.student_id}
                            </span>
                          )}
                          {note.student_name && (
                            <span className="text-[11px] font-extrabold text-foreground">
                              {note.student_name}
                            </span>
                          )}
                          {note.seat_number && (
                            <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-background/70 border border-panel-border text-text-muted">
                              Seat {note.seat_number}
                            </span>
                          )}
                        </div>
                      )}

                      <p
                        className={`text-[11px] text-foreground whitespace-pre-wrap leading-snug ${
                          note.is_resolved ? "line-through" : ""
                        }`}
                      >
                        {note.note_text}
                      </p>

                      <div className="flex items-center justify-between pt-1 border-t border-black/10 dark:border-white/10 text-[9px] text-text-muted">
                        <span>
                          <strong>{note.created_by || "Librarian"}</strong> &bull;{" "}
                          {new Date(note.created_at).toLocaleDateString("en-IN", {
                            day: "2-digit",
                            month: "short",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleToggleResolved(note)}
                            className="font-bold hover:underline text-emerald-700 dark:text-emerald-400 cursor-pointer"
                          >
                            {note.is_resolved ? "Reopen" : "✓ Resolve"}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(note.id)}
                            className="font-bold hover:underline text-rose-600 dark:text-rose-400 cursor-pointer"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </>
      )}
    </>
  );
}
