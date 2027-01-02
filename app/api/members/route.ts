import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { resolveLibraryId, isDemoSlug } from "@/lib/tenant";
import { getDemoMembers } from "@/lib/demoData";
import { getTodayIST } from "@/lib/dates";
import { requireStaff } from "@/lib/serverAuth";

// GET /api/members
// - ?slug=target-library&left_this_month=true -> students who vacated/left in current month
// - ?slug=target-library&q=manas -> search by name, phone, or student_id
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q")?.trim();
  const slug = searchParams.get("slug");
  const leftThisMonth =
    searchParams.get("left_this_month") === "true" ||
    searchParams.get("filter") === "left_this_month";
  const joinedThisMonth =
    searchParams.get("joined_this_month") === "true" ||
    searchParams.get("filter") === "joined_this_month";

  let libraryId = "00000000-0000-0000-0000-000000000001";
  let authSession: { libraryId?: string; slug?: string } | undefined;
  if (!isDemoSlug(slug)) {
    const auth = requireStaff(req, slug || undefined);
    if (!auth.authorized) {
      return NextResponse.json({ error: auth.error || "Staff authentication required." }, { status: auth.status || 401 });
    }
    authSession = auth.session;
  }

  if (slug) {
    try {
      libraryId = await resolveLibraryId(slug, authSession);
    } catch {
      return NextResponse.json({ error: "Library not found" }, { status: 404 });
    }
  }

  // Feature: Students who left this month
  if (leftThisMonth) {
    if (isDemoSlug(slug)) {
      return NextResponse.json([
        {
          receipt_no: 801,
          student_id: 901,
          start_date: "2026-09-25",
          end_date: "2026-10-25",
          is_vacated: true,
          shift_type: "morning",
          subscription_type: "half_day",
          seats: { seat_number: 14 },
          members: {
            name: "Rohit Sharma",
            phone: "9876543210",
            student_id: 901,
            aadhar_no: "XXXX-XXXX-1234",
            date_of_joining: "2026-08-01",
          },
        },
        {
          receipt_no: 802,
          student_id: 902,
          start_date: "2026-09-20",
          end_date: "2026-10-20",
          is_vacated: true,
          shift_type: "evening",
          subscription_type: "half_day",
          seats: { seat_number: 28 },
          members: {
            name: "Pooja Verma",
            phone: "9812345678",
            student_id: 902,
            aadhar_no: "XXXX-XXXX-5678",
            date_of_joining: "2026-08-15",
          },
        },
      ]);
    }

    const today = getTodayIST(); // "YYYY-MM-DD" in IST
    const year = parseInt(today.slice(0, 4), 10);
    const month = parseInt(today.slice(5, 7), 10);
    const monthPadded = String(month).padStart(2, "0");
    const firstDay = `${year}-${monthPadded}-01`;
    const lastDayNum = new Date(year, month, 0).getDate();
    const lastDay = `${year}-${monthPadded}-${String(lastDayNum).padStart(2, "0")}`;

    const { data, error } = await supabase
      .from("receipts")
      .select(
        "receipt_no, student_id, start_date, end_date, is_vacated, shift_type, subscription_type, seats(seat_number), members(name, phone, student_id, aadhar_no, date_of_joining)"
      )
      .eq("library_id", libraryId)
      .eq("is_vacated", true)
      .gte("end_date", firstDay)
      .lte("end_date", lastDay)
      .order("end_date", { ascending: false });

    if (error) {
      console.error("GET /api/members error:", error);
      return NextResponse.json({ error: "Failed to load members" }, { status: 500 });
    }

    // Exclude students who currently have an active non-vacated receipt (e.g. seat switchers)
    const studentIds = Array.from(new Set((data || []).map((item: any) => item.student_id)));
    const activeStudentIds = new Set<number>();
    if (studentIds.length > 0) {
      const { data: activeRecs } = await supabase
        .from("receipts")
        .select("student_id")
        .eq("library_id", libraryId)
        .in("student_id", studentIds)
        .eq("is_vacated", false)
        .gte("end_date", today);
      for (const r of activeRecs || []) {
        activeStudentIds.add(r.student_id);
      }
    }

    // Deduplicate by student_id so students vacated twice only appear once (with their latest vacated receipt)
    const seenStudents = new Set<number>();
    const deduplicatedLeft: any[] = [];
    for (const item of data || []) {
      if (activeStudentIds.has(item.student_id)) continue;
      if (!seenStudents.has(item.student_id)) {
        seenStudents.add(item.student_id);
        deduplicatedLeft.push(item);
      }
    }

    return NextResponse.json(deduplicatedLeft);
  }

  // Feature: New members who joined in the current month
  if (joinedThisMonth) {
    if (isDemoSlug(slug)) {
      const today = getTodayIST();
      return NextResponse.json([
        {
          student_id: 903,
          name: "Ananya Verma",
          phone: "9811223344",
          date_of_joining: today,
          receipts: [
            {
              receipt_no: 803,
              start_date: today,
              end_date: today,
              is_vacated: false,
              shift_type: null,
              subscription_type: "full_day",
              seats: { seat_number: 11 },
            },
          ],
        },
      ]);
    }

    const today = getTodayIST();
    const year = parseInt(today.slice(0, 4), 10);
    const month = parseInt(today.slice(5, 7), 10);
    const monthPadded = String(month).padStart(2, "0");
    const firstDay = `${year}-${monthPadded}-01`;
    const lastDayNum = new Date(year, month, 0).getDate();
    const lastDay = `${year}-${monthPadded}-${String(lastDayNum).padStart(2, "0")}`;

    const { data, error } = await supabase
      .from("members")
      .select(
        "student_id, name, phone, aadhar_no, date_of_joining, created_at, receipts(receipt_no, start_date, end_date, is_vacated, shift_type, subscription_type, seats(seat_number))"
      )
      .eq("library_id", libraryId)
      .gte("date_of_joining", firstDay)
      .lte("date_of_joining", lastDay)
      .order("date_of_joining", { ascending: false })
      .order("student_id", { ascending: false });

    if (error) {
      console.error("GET /api/members error:", error);
      return NextResponse.json({ error: "Failed to load members" }, { status: 500 });
    }
    const sortedData = (data || []).map((m: any) => ({
      ...m,
      receipts: Array.isArray(m.receipts)
        ? [...m.receipts].sort((a: any, b: any) => (Number(b.receipt_no) || 0) - (Number(a.receipt_no) || 0))
        : [],
    }));
    return NextResponse.json(sortedData);
  }

  // Search feature: by name, phone, or student_id
  if (q) {
    if (isDemoSlug(slug)) {
      return NextResponse.json(getDemoMembers(q));
    }

    const isNumeric = /^\d+$/.test(q);
    let query = supabase
      .from("members")
      .select(
        "student_id, name, phone, aadhar_no, date_of_joining, created_at, receipts(receipt_no, start_date, end_date, is_vacated, shift_type, subscription_type, seats(seat_number))"
      )
      .eq("library_id", libraryId)
      .order("student_id", { ascending: false });

    if (isNumeric && q.length <= 6) {
      query = query.or(`student_id.eq.${q},phone.ilike.%${q}%,name.ilike.%${q}%`);
    } else {
      query = query.or(`name.ilike.%${q}%,phone.ilike.%${q}%`);
    }

    const { data, error } = await query.limit(50);
    if (error) {
      console.error("GET /api/members error:", error);
      return NextResponse.json({ error: "Failed to load members" }, { status: 500 });
    }
    return NextResponse.json(data || []);
  }

  // If no query and not filtering by left students, do not dump all students
  return NextResponse.json([]);
}
