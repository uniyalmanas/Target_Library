import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { getLibraryBySlug, DEFAULT_LIBRARY_ID } from "@/lib/tenant";
import { requireOwner } from "@/lib/serverAuth";
import { getTodayIST } from "@/lib/dates";
import { normalizePhone10 } from "@/lib/phone";

export const dynamic = "force-dynamic";

async function fetchAllTenantRows(table: string, libraryId: string, orderCol: string) {
  let all: any[] = [];
  let from = 0;
  const pageSize = 1000;
  while (true) {
    const { data, error } = await supabase
      .from(table)
      .select("*")
      .eq("library_id", libraryId)
      .order(orderCol, { ascending: true })
      .range(from, from + pageSize - 1);
    if (error) throw error;
    if (!data || data.length === 0) break;
    all = all.concat(data);
    if (data.length < pageSize) break;
    from += pageSize;
  }
  return all;
}

/**
 * GET /api/logs?slug=target-library&mode=logs|health
 * Owner-only endpoint for viewing immutable audit logs and running live DB health checks.
 */
export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const slug = searchParams.get("slug") || "target-library";
    const mode = searchParams.get("mode") || "logs";
    const actionFilter = searchParams.get("action")?.trim();
    const q = searchParams.get("q")?.trim().toLowerCase();

    const auth = requireOwner(req, slug);
    if (!auth.authorized) {
      return NextResponse.json(
        { error: auth.error || "Only the Library Owner can view Audit Logs & Health Checks." },
        { status: auth.status || 403 }
      );
    }

    let libraryId = DEFAULT_LIBRARY_ID;
    try {
      const lib = await getLibraryBySlug(slug);
      libraryId = lib.id;
    } catch {
      // fallback
    }

    if (mode === "health") {
      const [members, receipts] = await Promise.all([
        fetchAllTenantRows("members", libraryId, "student_id"),
        fetchAllTenantRows("receipts", libraryId, "receipt_no"),
      ]);

      const today = getTodayIST();
      const activeReceipts = receipts.filter(
        (r) => !r.is_vacated && !r.is_cancelled && r.end_date >= today
      );
      const activeStudentIds = new Set(activeReceipts.map((r) => r.student_id));
      const memberIds = new Set(members.map((m) => m.student_id));

      const byPhone = new Map<string, { student_id: number; name: string }[]>();
      const byPhoneName = new Map<string, { phone: string; name: string; studentIds: number[] }>();
      const missingPhones: { student_id: number; name: string; isActive: boolean }[] = [];

      for (const m of members) {
        const p = normalizePhone10(m.phone);
        if (!p) {
          missingPhones.push({
            student_id: m.student_id,
            name: m.name,
            isActive: activeStudentIds.has(m.student_id),
          });
          continue;
        }
        if (!byPhone.has(p)) byPhone.set(p, []);
        byPhone.get(p)!.push({ student_id: m.student_id, name: m.name });

        const normName = (m.name || "").trim().toLowerCase().replace(/\s+/g, " ");
        const pnKey = `${p}::${normName}`;
        if (!byPhoneName.has(pnKey)) {
          byPhoneName.set(pnKey, { phone: p, name: m.name, studentIds: [] });
        }
        byPhoneName.get(pnKey)!.studentIds.push(m.student_id);
      }

      const duplicatePhoneNames = [...byPhoneName.values()].filter((g) => g.studentIds.length > 1);
      const sharedFamilyPhones = [...byPhone.entries()]
        .filter(([, list]) => list.length > 1)
        .map(([phone, list]) => ({ phone, members: list }));

      const orphanReceiptsCount = receipts.filter((r) => !memberIds.has(r.student_id)).length;

      const bySeat = new Map<number, any[]>();
      for (const r of activeReceipts) {
        if (!r.seat_id || r.shift_type === "floating") continue;
        if (!bySeat.has(r.seat_id)) bySeat.set(r.seat_id, []);
        bySeat.get(r.seat_id)!.push(r);
      }
      const fullDaySeatConflicts: { seat_id: number; receiptNos: number[] }[] = [];
      for (const [seatId, list] of bySeat.entries()) {
        const full = list.filter((r) => r.subscription_type === "full_day");
        if (full.length > 1) {
          fullDaySeatConflicts.push({
            seat_id: seatId,
            receiptNos: full.map((r) => r.receipt_no),
          });
        }
      }

      return NextResponse.json({
        checkedAt: new Date().toISOString(),
        totalMembers: members.length,
        totalReceipts: receipts.length,
        activeReceiptsToday: activeReceipts.length,
        duplicatePhoneNames,
        sharedFamilyPhones,
        missingPhones,
        orphanReceiptsCount,
        fullDaySeatConflicts,
      });
    }

    // Default: mode === "logs"
    let query = supabase
      .from("audit_logs")
      .select("*")
      .eq("library_id", libraryId)
      .order("created_at", { ascending: false })
      .limit(250);

    if (actionFilter && actionFilter !== "ALL") {
      query = query.eq("action", actionFilter);
    }

    const { data, error } = await query;
    if (error) {
      if (error.code === "42P01" || error.message?.includes("audit_logs")) {
        return NextResponse.json({ logs: [], tableMissing: true });
      }
      console.error("GET /api/logs error:", error);
      return NextResponse.json({ error: "Failed to load logs" }, { status: 500 });
    }

    let logs = data || [];
    if (q) {
      logs = logs.filter(
        (l: any) =>
          (l.summary || "").toLowerCase().includes(q) ||
          (l.entity_id || "").toLowerCase().includes(q) ||
          (l.action || "").toLowerCase().includes(q)
      );
    }

    return NextResponse.json({ logs, tableMissing: false });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load logs" },
      { status: 500 }
    );
  }
}
