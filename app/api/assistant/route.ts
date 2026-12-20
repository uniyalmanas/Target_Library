import { NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { supabase } from "@/lib/supabase";
import { requireStaff } from "@/lib/serverAuth";
import { resolveLibraryId, getLibraryBySlug, getLibrarySettings, isDemoSlug } from "@/lib/tenant";
import { computeEndDate, getTodayIST } from "@/lib/dates";
import { checkRateLimit } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

const MODEL_FALLBACK_ORDER = [
  "gemini-flash-latest",
  "gemini-flash-lite-latest",
  "gemma-4-31b-it",
  "gemma-4-26b-a4b-it",
];

interface ReceiptMember {
  student_id?: number;
  name?: string | null;
  phone?: string | null;
}

type MemberJoin = ReceiptMember | ReceiptMember[] | null | undefined;

interface AssistantReceiptRow {
  receipt_no: number;
  student_id: number;
  seat_id: number;
  subscription_type: string;
  shift_type: string | null;
  amount_paid: number | null;
  expected_amount?: number | null;
  payment_mode: string | null;
  start_date: string;
  end_date: string;
  is_vacated?: boolean | null;
  is_cancelled?: boolean | null;
  members?: MemberJoin;
}

interface DualSeatStudent {
  student_id: number;
  name?: string | null;
  phone?: string | null;
  seats: Array<{
    seat: number;
    receipt_no: number;
    status: string;
    dates: string;
  }>;
}

interface FullDayClash {
  seat: number;
  occupants: Array<{
    receipt_no: number;
    student_id: number;
    name?: string | null;
    phone?: string | null;
    status: string;
    dates: string;
  }>;
}

interface MatchedStudent {
  student_id: number;
  name?: string | null;
  phone?: string | null;
  seat: number | string;
  receipt_no: number;
  status: string;
  dates: string;
  amount_paid: number | null;
}

interface CollectionSummary {
  total: number;
  cash: number;
  upi: number;
  count: number;
}

interface AssistantLibraryContext {
  today_ist: string;
  library: {
    name: string;
    slug: string;
    total_seats: number;
  };
  stats: {
    active_receipts: number;
    overdue_receipts: number;
    collections_today_by_start_date: CollectionSummary;
    collections_this_month_by_start_date: CollectionSummary;
  };
  health_alerts: {
    dual_seat_students: DualSeatStudent[];
    full_day_seat_clashes: FullDayClash[];
  };
  targeted_lookup: {
    seats: Array<{
      seat: number;
      receipts: Array<{
        receipt_no: number;
        student_id: number;
        name?: string | null;
        phone?: string | null;
        plan: string;
        shift: string | null;
        amount_paid: number | null;
        status: string;
        dates: string;
      }>;
    }>;
    students: MatchedStudent[];
  };
  most_overdue_sample: Array<{
    seat: number | string;
    student_id: number;
    name?: string | null;
    phone?: string | null;
    end_date: string;
    amount_paid: number | null;
    receipt_no: number;
  }>;
  recent_audit_logs: Array<Record<string, unknown>>;
}

function getMember(m: MemberJoin): ReceiptMember | null {
  if (!m) return null;
  return Array.isArray(m) ? (m[0] ?? null) : m;
}

function isHindiQuery(q: string): boolean {
  return /[\u0900-\u097F]/.test(q) || /\b(kaun|kitna|kitne|batao|bata|kya|aaj|mahine|mahina|khali|baitha|baithi|paisa|paise|udhar|baaki|baki|kahan|kaise)\b/i.test(q);
}

function tryFastDirectReply(ctx: AssistantLibraryContext, question: string): string | null {
  const q = question.toLowerCase();
  const hi = isHindiQuery(question);
  const lines: string[] = [];

  if (ctx.targeted_lookup?.seats?.length > 0) {
    for (const s of ctx.targeted_lookup.seats) {
      if (!s.receipts || s.receipts.length === 0) {
        lines.push(
          hi
            ? `Seat #${s.seat} abhi bilkul khali hai.`
            : `Seat #${s.seat} is currently free.`
        );
      } else {
        for (const r of s.receipts) {
          lines.push(
            hi
              ? `Seat #${s.seat} par ${r.name || "Student"} (ID #${r.student_id}${r.phone ? `, ${r.phone}` : ""}) ${r.status === "ACTIVE" ? "active" : "overdue"} hain, ${r.dates} tak, ${r.amount_paid} rupees.`
              : `Seat #${s.seat}: ${r.name || "Unknown"} (ID #${r.student_id}${r.phone ? `, ${r.phone}` : ""}) is ${r.status}, ${r.dates}, ₹${r.amount_paid}.`
          );
        }
      }
    }
    if (lines.length > 0) return lines.join("\n");
  }

  if (ctx.targeted_lookup?.students?.length > 0) {
    for (const st of ctx.targeted_lookup.students.slice(0, 5)) {
      lines.push(
        hi
          ? `${st.name} (ID #${st.student_id}, ${st.phone || "no phone"}) Seat #${st.seat} par ${st.status === "ACTIVE" ? "active" : "overdue"} hain, ${st.dates}, ${st.amount_paid} rupees.`
          : `#${st.student_id} ${st.name} (${st.phone || "no phone"}) — Seat #${st.seat} [${st.status}] ${st.dates}, ₹${st.amount_paid}.`
      );
    }
    return lines.join("\n");
  }

  if (q.includes("clash") || q.includes("duplicate") || q.includes("conflict") || q.includes("error")) {
    const dual = ctx.health_alerts?.dual_seat_students || [];
    const clashes = ctx.health_alerts?.full_day_seat_clashes || [];
    lines.push(
      `Live Seat Check: ${dual.length} dual-seat student(s) and ${clashes.length} full-day clash(es).`
    );
    for (const d of dual.slice(0, 4)) {
      lines.push(
        `• #${d.student_id} ${d.name}: ${d.seats.map((s) => `Seat #${s.seat} [${s.status}]`).join(" & ")}`
      );
    }
    for (const c of clashes.slice(0, 4)) {
      lines.push(
        `• Seat #${c.seat}: ${c.occupants.map((o) => `#${o.student_id} ${o.name} [${o.status}]`).join(" vs ")}`
      );
    }
    return lines.join("\n");
  }

  if (q.includes("overdue") || q.includes("due") || q.includes("baaki") || q.includes("baki")) {
    lines.push(
      hi
        ? `Abhi ${ctx.stats.overdue_receipts} students ki fees overdue hai. Sabse purane due:`
        : `There are ${ctx.stats.overdue_receipts} overdue receipts. Top overdue:`
    );
    for (const r of (ctx.most_overdue_sample || []).slice(0, 5)) {
      lines.push(
        `• Seat #${r.seat} — ${r.name} (#${r.student_id}), expired ${r.end_date}, ₹${r.amount_paid}`
      );
    }
    return lines.join("\n");
  }

  if (q.includes("cash") || q.includes("upi") || q.includes("collection") || q.includes("कलेक्शन") || q.includes("today") || q.includes("aaj") || q.includes("आज") || q.includes("month")) {
    const t = ctx.stats.collections_today_by_start_date;
    const m = ctx.stats.collections_this_month_by_start_date;
    return hi
      ? `Aaj ka total collection ${t.total} rupees hai (${t.count} receipts: Cash ${t.cash} rupees, UPI ${t.upi} rupees). Is mahine ka total ${m.total} rupees hai.`
      : `Today's collection is ₹${t.total} (${t.count} receipts — Cash: ₹${t.cash}, UPI: ₹${t.upi}). This month's total is ₹${m.total}.`;
  }

  if (q.includes("family") || q.includes("parivar") || q.includes("परिवार")) {
    return hi
      ? `Family member add karne ke liye New Receipt mein 10-digit phone dalein, phir "+ New Family Member (Same Phone)" par click karke naya naam bharein. Unhe alag Student ID mil jayegi.`
      : `To admit a family member, enter the 10-digit phone in New Receipt, click "+ New Family Member (Same Phone)", and enter their name to assign a separate Student ID.`;
  }

  return null;
}

function buildDeterministicFallbackReply(ctx: AssistantLibraryContext, question: string): string {
  const direct = tryFastDirectReply(ctx, question);
  if (direct) return direct;
  return [
    `${ctx.library.name} Live Snapshot (${ctx.today_ist}):`,
    `• Active Seats: ${ctx.stats.active_receipts} | Overdue: ${ctx.stats.overdue_receipts}`,
    `• Today's Collections: ₹${ctx.stats.collections_today_by_start_date.total} (Cash ₹${ctx.stats.collections_today_by_start_date.cash} / UPI ₹${ctx.stats.collections_today_by_start_date.upi})`,
    `• Dual-seat alerts: ${ctx.health_alerts.dual_seat_students.length} | Clashes: ${ctx.health_alerts.full_day_seat_clashes.length}`,
  ].join("\n");
}

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

/**
 * Extracts explicit seat numbers or 10-digit phone numbers / student IDs from the user's message
 * so the server can attach exact live Supabase rows to the prompt in a single fast round-trip.
 */
function extractLookupHints(text: string) {
  const seatMatches = [...text.matchAll(/(?:seat|desk|#)\s*#?\s*(\d{1,4})/gi)].map((m) => Number(m[1]));
  const phoneMatches = [...text.matchAll(/\b([6-9]\d{9})\b/g)].map((m) => m[1]);
  const idMatches = [...text.matchAll(/(?:id|student)\s*#?\s*(\d{1,6})/gi)].map((m) => Number(m[1]));

  // Also grab potential name tokens (words >= 3 chars excluding common stop words)
  const stopWords = new Set([
    "who", "what", "when", "where", "why", "how", "seat", "seats", "student", "students",
    "check", "find", "show", "tell", "about", "with", "from", "this", "that", "have", "has",
    "today", "month", "overdue", "due", "fees", "fee", "cash", "upi", "total", "collection",
    "collections", "library", "vacate", "family", "member", "members", "phone", "number",
    "clash", "clashes", "duplicate", "duplicates", "issue", "problem", "error", "please",
    "give", "list", "all", "are", "the", "for", "and", "can", "you", "their", "them",
  ]);
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !/^\d+$/.test(w) && !stopWords.has(w));

  return {
    seats: [...new Set(seatMatches)].slice(0, 5),
    phones: [...new Set(phoneMatches)].slice(0, 3),
    studentIds: [...new Set(idMatches)].slice(0, 5),
    nameKeywords: [...new Set(words)].slice(0, 3),
  };
}

async function gatherLiveLibraryContext(
  libraryId: string,
  slug: string,
  latestQuestion: string
): Promise<AssistantLibraryContext> {
  const today = getTodayIST();
  const cutoff45 = computeEndDate(today, -45);
  const hints = extractLookupHints(latestQuestion);

  const [lib, settings, visibleReceiptsRes, recentLogsRes] = await Promise.all([
    getLibraryBySlug(slug),
    getLibrarySettings(libraryId),
    supabase
      .from("receipts")
      .select(
        "receipt_no, student_id, seat_id, subscription_type, shift_type, amount_paid, expected_amount, payment_mode, start_date, end_date, is_vacated, members(student_id, name, phone)"
      )
      .eq("library_id", libraryId)
      .neq("is_vacated", true)
      .gte("end_date", cutoff45)
      .order("receipt_no", { ascending: false }),
    supabase
      .from("audit_logs")
      .select("action, actor_role, entity_type, entity_id, summary, created_at")
      .eq("library_id", libraryId)
      .order("created_at", { ascending: false })
      .limit(10),
  ]);

  const rawReceipts = (visibleReceiptsRes.data || []) as AssistantReceiptRow[];
  const visible = rawReceipts.filter((r) => !r.is_cancelled);
  const active = visible.filter((r) => r.end_date >= today);
  const overdue = visible.filter((r) => r.end_date < today);

  // Compute today's collections & monthly collections from active/recent receipts
  const monthPrefix = today.slice(0, 7);
  const todayReceipts = visible.filter((r) => r.start_date === today);
  const monthReceipts = visible.filter((r) => String(r.start_date || "").startsWith(monthPrefix));

  const sumByMode = (arr: AssistantReceiptRow[]): CollectionSummary =>
    arr.reduce<CollectionSummary>(
      (acc, r) => {
        const amt = Number(r.amount_paid) || 0;
        acc.total += amt;
        if (r.payment_mode === "online") acc.upi += amt;
        else acc.cash += amt;
        return acc;
      },
      { total: 0, cash: 0, upi: 0, count: arr.length }
    );

  // Detect true live multi-seat students or clashes (matching /api/seats deduplication:
  // 1) latest receipt per (student_id, seat_id, shift_type)
  // 2) an active full_day receipt on a seat supersedes older overdue receipts on that seat)
  const nonFloating = visible.filter((r) => r.shift_type !== "floating");
  const sortedDesc = [...nonFloating].sort((a, b) => {
    const endCmp = String(b.end_date || "").localeCompare(String(a.end_date || ""));
    if (endCmp !== 0) return endCmp;
    return (Number(b.receipt_no) || 0) - (Number(a.receipt_no) || 0);
  });

  const claimedShiftSeat = new Set<string>();
  const dedupedNonFloating: AssistantReceiptRow[] = [];
  for (const r of sortedDesc) {
    const key = `${r.student_id}-${r.seat_id}-${r.shift_type || "default"}`;
    if (claimedShiftSeat.has(key)) continue;
    claimedShiftSeat.add(key);
    dedupedNonFloating.push(r);
  }

  const bySeatAll = new Map<number, AssistantReceiptRow[]>();
  for (const r of dedupedNonFloating) {
    if (!bySeatAll.has(r.seat_id)) bySeatAll.set(r.seat_id, []);
    bySeatAll.get(r.seat_id)!.push(r);
  }

  // Filter out overdue receipts superseded by an active full_day receipt on the same seat
  const bySeat = new Map<number, AssistantReceiptRow[]>();
  const byStudent = new Map<number, AssistantReceiptRow[]>();
  for (const [seatId, list] of bySeatAll.entries()) {
    const hasActiveFullDay = list.some((x) => x.end_date >= today && x.subscription_type === "full_day");
    const effectiveList = list.filter((x) => !(hasActiveFullDay && x.end_date < today));
    bySeat.set(seatId, effectiveList);
    for (const r of effectiveList) {
      if (!byStudent.has(r.student_id)) byStudent.set(r.student_id, []);
      byStudent.get(r.student_id)!.push(r);
    }
  }

  const dualSeatStudents: DualSeatStudent[] = [];
  for (const [sid, list] of byStudent.entries()) {
    const distinctSeats = [...new Set(list.map((x) => x.seat_id))];
    if (distinctSeats.length > 1) {
      const member = getMember(list[0]?.members);
      dualSeatStudents.push({
        student_id: sid,
        name: member?.name,
        phone: member?.phone,
        seats: list.map((x) => ({
          seat: x.seat_id,
          receipt_no: x.receipt_no,
          status: x.end_date >= today ? "ACTIVE" : "OVERDUE",
          dates: `${x.start_date} to ${x.end_date}`,
        })),
      });
    }
  }

  const fullDayClashes: FullDayClash[] = [];
  for (const [seatId, list] of bySeat.entries()) {
    const distinctStudents = new Set(list.map((x) => x.student_id));
    if (distinctStudents.size > 1 && list.some((x) => x.subscription_type === "full_day")) {
      fullDayClashes.push({
        seat: seatId,
        occupants: list.map((x) => {
          const member = getMember(x.members);
          return {
            receipt_no: x.receipt_no,
            student_id: x.student_id,
            name: member?.name,
            phone: member?.phone,
            status: x.end_date >= today ? "ACTIVE" : "OVERDUE",
            dates: `${x.start_date} to ${x.end_date}`,
          };
        }),
      });
    }
  }

  // Targeted lookups based on question hints
  const targetedSeats = hints.seats.map((seatNum) => ({
    seat: seatNum,
    receipts: (bySeat.get(seatNum) || []).map((x) => {
      const member = getMember(x.members);
      return {
        receipt_no: x.receipt_no,
        student_id: x.student_id,
        name: member?.name,
        phone: member?.phone,
        plan: x.subscription_type,
        shift: x.shift_type,
        amount_paid: x.amount_paid,
        status: x.end_date >= today ? "ACTIVE" : "OVERDUE",
        dates: `${x.start_date} to ${x.end_date}`,
      };
    }),
  }));

  const matchedStudents: MatchedStudent[] = [];
  if (hints.phones.length > 0 || hints.studentIds.length > 0 || hints.nameKeywords.length > 0) {
    const seenIds = new Set<number>();
    for (const r of visible) {
      const m = getMember(r.members);
      if (!m) continue;
      const phoneMatch = hints.phones.some((p) => String(m.phone || "").includes(p));
      const idMatch = hints.studentIds.includes(Number(r.student_id));
      const nameMatch = hints.nameKeywords.some((kw) =>
        String(m.name || "").toLowerCase().includes(kw)
      );
      if ((phoneMatch || idMatch || nameMatch) && !seenIds.has(r.receipt_no)) {
        seenIds.add(r.receipt_no);
        matchedStudents.push({
          student_id: r.student_id,
          name: m.name,
          phone: m.phone,
          seat: r.shift_type === "floating" ? "Floating" : r.seat_id,
          receipt_no: r.receipt_no,
          status: r.end_date >= today ? "ACTIVE" : "OVERDUE",
          dates: `${r.start_date} to ${r.end_date}`,
          amount_paid: r.amount_paid,
        });
      }
    }
  }

  const topOverdue = overdue
    .slice()
    .sort((a, b) => String(a.end_date).localeCompare(String(b.end_date)))
    .slice(0, 15)
    .map((r) => {
      const member = getMember(r.members);
      return {
        seat: r.shift_type === "floating" ? "Floating" : r.seat_id,
        student_id: r.student_id,
        name: member?.name,
        phone: member?.phone,
        end_date: r.end_date,
        amount_paid: r.amount_paid,
        receipt_no: r.receipt_no,
      };
    });

  return {
    today_ist: today,
    library: {
      name: lib.name,
      slug: lib.slug,
      total_seats: settings?.total_seats || 297,
    },
    stats: {
      active_receipts: active.length,
      overdue_receipts: overdue.length,
      collections_today_by_start_date: sumByMode(todayReceipts),
      collections_this_month_by_start_date: sumByMode(monthReceipts),
    },
    health_alerts: {
      dual_seat_students: dualSeatStudents.slice(0, 10),
      full_day_seat_clashes: fullDayClashes.slice(0, 10),
    },
    targeted_lookup: {
      seats: targetedSeats,
      students: matchedStudents.slice(0, 20),
    },
    most_overdue_sample: topOverdue,
    recent_audit_logs: (recentLogsRes.data || []).slice(0, 8),
  };
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const slug = String(body?.slug || "").trim();
    const message = String(body?.message || "").trim();
    const history = Array.isArray(body?.history) ? (body.history as ChatMessage[]).slice(-6) : [];

    if (!slug || !message) {
      return NextResponse.json({ error: "Missing slug or message." }, { status: 400 });
    }

    if (isDemoSlug(slug)) {
      return NextResponse.json({
        reply:
          "You are in **Demo Lounge**. In a real library account, I can look up live seats, overdue students, fee totals, seat clashes, and guide staff step-by-step!",
        model: "demo",
      });
    }

    const auth = requireStaff(req, slug);
    if (!auth.authorized) {
      return NextResponse.json(
        { error: auth.error || "Staff authorization required." },
        { status: auth.status || 401 }
      );
    }

    const rate = checkRateLimit(`assistant:${slug}:${auth.session?.role || "staff"}`, {
      windowMs: 60 * 1000,
      maxAttempts: 25,
      lockoutDurationMs: 60 * 1000,
    });
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many questions too quickly. Please wait a few seconds." },
        { status: 429 }
      );
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: "GEMINI_API_KEY is not configured on the server yet." },
        { status: 503 }
      );
    }

    const libraryId = await resolveLibraryId(slug, auth.session);
    const liveContext = await gatherLiveLibraryContext(libraryId, slug, message);

    // Fast path (~250ms): direct structured queries (seat, student, overdue, collections, clashes, family)
    // skip the 10s LLM round-trip so text appears instantly and voice starts right away.
    const fastReply = tryFastDirectReply(liveContext, message);
    if (fastReply) {
      return NextResponse.json({
        reply: fastReply,
        model: "live-db-instant",
      });
    }

    const systemInstruction = `You are the built-in KaroPadhai AI Assistant for "${liveContext.library.name}" (slug: ${liveContext.library.slug}).
You help librarians and library owners with:
1. Answering questions about their LIVE library data (seats, students, overdue fees, collections, seat clashes, recent audit logs) using ONLY the LIVE_DATABASE_CONTEXT JSON provided below.
2. Explaining how to use KaroPadhai features accurately:
   - Family phone sharing: Enter the 10-digit phone; if another relative uses it, click "+ New Family Member (Same Phone)" so each person gets a unique Student ID.
   - Wrong Student ID protection: If an existing ID is typed with a different name/phone, click "Clear ID" to register as a new student.
   - Moving seats: Issuing a receipt on a new seat auto-vacates expired old seats and prompts to vacate active old seats.
   - Sending QR on WhatsApp: In Due Fees, click "⚡ UPI QR", then use "Share QR Image + Message (Mobile)" on phone/tablet or "Copy QR & Open WhatsApp (Desktop)" + Ctrl+V on PC.
   - Vacating a seat: Go to Due Fees (or click the seat on Desk) -> click "Vacate" -> confirm in popup.

Strict rules:
- Bilingual Hindi & English: If the librarian asks in Hindi or Hinglish (e.g. "Seat 72 pe kaun hai?" or "आज का कलेक्शन बताओ"), reply naturally in warm, clear Hindi/Hinglish. If they ask in English, reply in clear Indian English. Keep responses concise and voice-friendly (no giant markdown tables when a short bullet list works).
- NEVER invent student names, phone numbers, receipt numbers, or amounts that are not in LIVE_DATABASE_CONTEXT. If something isn't in the context, say you couldn't find a matching active/45-day record and suggest searching in Members or Logs.
- Keep answers concise, warm, practical, and easy to read for an Indian library desk manager (bullet points work great).
- Never claim you modified the database — you are a read-only assistant.

LIVE_DATABASE_CONTEXT:
${JSON.stringify(liveContext)}`;

    const conversationText = [
      ...history.map((h) => `${h.role === "user" ? "Librarian" : "Assistant"}: ${h.content}`),
      `Librarian: ${message}`,
    ].join("\n\n");

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { apiVersion: "v1beta", timeout: 10000 },
    });
    let replyText = "";
    let usedModel = "";

    for (const model of MODEL_FALLBACK_ORDER) {
      try {
        const res = await Promise.race([
          ai.models.generateContent({
            model,
            contents: conversationText,
            config: {
              systemInstruction,
              temperature: 0.2,
              maxOutputTokens: 550,
            },
          }),
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error(`Model ${model} timed out`)), 10000)
          ),
        ]);
        const text = res.text?.trim();
        if (text) {
          replyText = text;
          usedModel = model;
          break;
        }
      } catch {
        // Continue to next fallback model on 404 / 503 / 429 / timeout
      }
    }

    if (!replyText) {
      replyText = buildDeterministicFallbackReply(liveContext, message);
      usedModel = "live-db-fallback";
    }

    return NextResponse.json({
      reply: replyText,
      model: usedModel,
    });
  } catch (err: unknown) {
    console.error("POST /api/assistant error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to process assistant request." },
      { status: 500 }
    );
  }
}
