import { getTodayIST, computeEndDate, computeCalendarMonthEnd } from "@/lib/dates";
import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { getLibraryBySlug, getLibrarySettings, DEFAULT_LIBRARY_ID, DEFAULT_SHIFTS, isDemoSlug } from "@/lib/tenant";
import { getDemoAdmissionRequests } from "@/lib/demoData";
import { doShiftsClash, getShiftDisplayLabel } from "@/lib/shifts";
import { requireStaff } from "@/lib/serverAuth";
import { insertWithSequenceRecovery } from "@/lib/supabaseSequence";
import { normalizePhone10, findMemberByPhone, namesMatch } from "@/lib/phone";
import { logAuditEvent } from "@/lib/auditLog";

export const dynamic = "force-dynamic";

// IP Sliding Window Rate Limiter for Admission Form Submissions (Anti-Spam)
const admissionIpTracker = new Map<string, { count: number; resetTime: number }>();
function checkAdmissionRateLimit(ip: string): boolean {
  const now = Date.now();
  const windowMs = 10 * 60 * 1000; // 10 minutes
  const maxAttempts = 10;

  const record = admissionIpTracker.get(ip);
  if (!record || now > record.resetTime) {
    admissionIpTracker.set(ip, { count: 1, resetTime: now + windowMs });
    return true;
  }

  if (record.count >= maxAttempts) {
    return false;
  }

  record.count += 1;
  return true;
}

/**
 * GET /api/admission-requests?slug=target-library
 * Used by desk librarian dashboard to listen for incoming requests
 */
export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const slug = searchParams.get("slug");
    const status = searchParams.get("status") || "pending";

    if (!isDemoSlug(slug)) {
      const auth = requireStaff(req, slug || undefined);
      if (!auth.authorized) {
        return NextResponse.json({ error: auth.error || "Staff authorization required." }, { status: auth.status || 401 });
      }
    }

    if (isDemoSlug(slug)) {
      return NextResponse.json({
        requests: status === "pending" ? getDemoAdmissionRequests() : [],
      });
    }

    let libraryId = DEFAULT_LIBRARY_ID;
    if (slug) {
      const lib = await getLibraryBySlug(slug);
      libraryId = lib.id;
    }

    const { data, error } = await supabase
      .from("admission_requests")
      .select("*")
      .eq("library_id", libraryId)
      .eq("status", status)
      .order("created_at", { ascending: false });

    if (error) {
      // Table might not be created yet, return empty list safely
      return NextResponse.json({ requests: [] });
    }

    return NextResponse.json({ requests: data || [] });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load requests" },
      { status: 500 }
    );
  }
}

/**
 * POST /api/admission-requests
 * Student Entrance QR submission with UPI UTR number
 */
export async function POST(req: Request) {
  try {
    const forwarded = req.headers.get("x-forwarded-for");
    const ip = forwarded ? forwarded.split(",")[0].trim() : "anonymous-client";

    if (!checkAdmissionRateLimit(ip)) {
      return NextResponse.json(
        { error: "Too many submission attempts. Please wait 10 minutes before trying again." },
        { status: 429 }
      );
    }

    const body = await req.json();
    const {
      slug,
      student_name,
      student_phone,
      aadhar_no,
      subscription_type,
      shift_type,
      has_sheet = false,
      amount_paid,
      payment_mode = "online",
      utr_number,
    } = body;

    if (!student_name || !student_phone || !subscription_type || !amount_paid) {
      return NextResponse.json(
        { error: "Name, phone, plan, and amount are required" },
        { status: 400 }
      );
    }

    if (student_name.trim().length > 100) {
      return NextResponse.json(
        { error: "Student name cannot exceed 100 characters" },
        { status: 400 }
      );
    }

    const normalizedPhone = normalizePhone10(student_phone);
    if (!normalizedPhone || normalizedPhone.length !== 10) {
      return NextResponse.json(
        { error: "Please enter a valid 10-digit mobile phone number" },
        { status: 400 }
      );
    }

    const library = await getLibraryBySlug(slug);

    const { data, error } = await supabase
      .from("admission_requests")
      .insert({
        library_id: library.id,
        student_name: student_name.trim(),
        student_phone: normalizedPhone,
        aadhar_no: aadhar_no?.trim() || null,
        subscription_type,
        shift_type: subscription_type === "half_day" ? shift_type : null,
        has_sheet: Boolean(has_sheet),
        amount_paid: Number(amount_paid),
        payment_mode,
        utr_number: utr_number?.trim() || null,
        status: "pending",
      })
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, request: data });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to submit admission" },
      { status: 500 }
    );
  }
}

/**
 * PUT /api/admission-requests
 * Desk Librarian: Approve or reject an admission request
 */
export async function PUT(req: Request) {
  try {
    const body = await req.json();
    const { id, status, seat_id, start_date, end_date, slug } = body;

    const auth = requireStaff(req, slug);
    if (!auth.authorized) {
      return NextResponse.json({ error: auth.error || "Staff authorization required." }, { status: auth.status || 401 });
    }

    if (!id || !status) {
      return NextResponse.json({ error: "ID and status are required" }, { status: 400 });
    }

    if (id.startsWith("demo-")) {
      if (status === "rejected") {
        return NextResponse.json({ success: true, status: "rejected" });
      }
      return NextResponse.json({
        success: true,
        status: "approved",
        student_id: 1099,
        receipt_no: 8999,
        message: `Allocated Seat #${seat_id || 3} to Arjun Kapoor (Demo)`,
      });
    }

    // Fetch the admission request
    const { data: request, error: fetchErr } = await supabase
      .from("admission_requests")
      .select("*")
      .eq("id", id)
      .single();

    if (fetchErr || !request) {
      return NextResponse.json({ error: "Admission request not found" }, { status: 404 });
    }

    // Verify tenant match to prevent cross-tenant request approval/rejection
    if (slug) {
      try {
        const targetLib = await getLibraryBySlug(slug);
        if (request.library_id && request.library_id !== targetLib.id) {
          return NextResponse.json({ error: "Access denied. Request belongs to another library." }, { status: 403 });
        }
      } catch {
        // fallback
      }
    }

    if (status === "rejected") {
      await supabase
        .from("admission_requests")
        .update({ status: "rejected", reviewed_at: new Date().toISOString() })
        .eq("id", id);

      if (request.library_id) {
        await logAuditEvent(supabase, {
          libraryId: request.library_id,
          actorRole: auth.session?.role || "staff",
          action: "ADMISSION_REJECTED",
          entityType: "admission",
          entityId: id,
          summary: `Rejected QR admission request from ${request.student_name} (${request.student_phone})`,
        });
      }

      return NextResponse.json({ success: true, status: "rejected" });
    }

    if (status === "approved") {
      if (!seat_id) {
        return NextResponse.json({ error: "Please allocate a seat to approve" }, { status: 400 });
      }

      // 1. Find or create member: reuse existing ID only if same phone AND same name;
      // family members with different names get their own unique student_id.
      const normalizedReqPhone = normalizePhone10(request.student_phone);
      let studentId: number;
      const existingMember = normalizedReqPhone
        ? await findMemberByPhone(supabase, request.library_id, normalizedReqPhone, undefined, request.student_name)
        : null;

      if (existingMember && namesMatch(existingMember.name, request.student_name)) {
        studentId = existingMember.student_id;
      } else {
        const { data: newMem, error: memErr } = await insertWithSequenceRecovery<{ student_id: number }>(
          "members",
          "student_id",
          {
            name: request.student_name,
            phone: normalizedReqPhone,
            aadhar_no: request.aadhar_no,
            date_of_joining: getTodayIST(),
            library_id: request.library_id,
          },
          "student_id"
        );

        if (memErr || !newMem) throw memErr || new Error("Failed to create member");
        studentId = newMem.student_id;
      }

      // 2. Validate seat availability & shift conflict
      const todayStr = getTodayIST();
      const sDate = start_date || todayStr;
      const eDate =
        end_date ||
        computeCalendarMonthEnd(sDate, 1);

      let shiftsConfig = DEFAULT_SHIFTS;
      try {
        const settings = await getLibrarySettings(request.library_id);
        if (settings?.shifts_config && settings.shifts_config.length > 0) {
          shiftsConfig = settings.shifts_config;
        }
      } catch {
        // fallback
      }

      const { data: activeOnSeat } = await supabase
        .from("receipts")
        .select("receipt_no, subscription_type, shift_type, start_date, end_date, is_vacated, members(name)")
        .eq("seat_id", Number(seat_id))
        .eq("library_id", request.library_id)
        .neq("is_vacated", true)
        .gte("end_date", todayStr);

      let conflictingReceipt: any = null;
      const conflict = (activeOnSeat ?? [])
        .filter((r: any) => !r.is_vacated && !r.is_cancelled)
        .some((r) => {
        const isDateOverlap = r.start_date <= eDate && r.end_date >= sDate;
        if (!isDateOverlap) return false;

        if (r.subscription_type === "full_day" || request.subscription_type === "full_day") {
          conflictingReceipt = r;
          return true;
        }

        if (doShiftsClash(r.shift_type, request.shift_type, shiftsConfig)) {
          conflictingReceipt = r;
          return true;
        }

        return false;
      });

      if (conflict) {
        const conflictShiftName = getShiftDisplayLabel(
          conflictingReceipt?.shift_type,
          conflictingReceipt?.subscription_type,
          shiftsConfig
        );
        const occupantName = conflictingReceipt?.members?.name ? ` by ${conflictingReceipt.members.name}` : "";
        return NextResponse.json(
          {
            error: `Seat #${seat_id} is already occupied${occupantName} for conflicting shift: "${conflictShiftName}". Please select another seat.`,
          },
          { status: 409 }
        );
      }

      // 3. Generate Receipt

      const { data: receipt, error: recErr } = await insertWithSequenceRecovery<{ receipt_no: number }>(
        "receipts",
        "receipt_no",
        {
          student_id: studentId,
          seat_id: Number(seat_id),
          subscription_type: request.subscription_type,
          shift_type: request.shift_type,
          has_sheet: request.has_sheet,
          amount_paid: request.amount_paid,
          payment_mode: request.payment_mode || "online",
          utr_number: request.utr_number,
          start_date: sDate,
          end_date: eDate,
          library_id: request.library_id,
        },
        "receipt_no"
      );

      if (recErr || !receipt) throw recErr || new Error("Failed to generate receipt");

      // 3. Mark request as approved
      await supabase
        .from("admission_requests")
        .update({
          status: "approved",
          assigned_seat_id: Number(seat_id),
          assigned_receipt_no: receipt.receipt_no,
          reviewed_at: new Date().toISOString(),
        })
        .eq("id", id);

      await logAuditEvent(supabase, {
        libraryId: request.library_id,
        actorRole: auth.session?.role || "staff",
        action: "ADMISSION_APPROVED",
        entityType: "admission",
        entityId: receipt.receipt_no,
        summary: `Approved QR admission for ${request.student_name} (ID #${studentId}, Receipt #${receipt.receipt_no}, ₹${request.amount_paid})`,
        afterData: { student_id: studentId, receipt_no: receipt.receipt_no, seat_id: Number(seat_id) },
      });

      return NextResponse.json({
        success: true,
        receipt_no: receipt.receipt_no,
        student_id: studentId,
      });
    }

    return NextResponse.json({ error: "Invalid status" }, { status: 400 });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to process approval" },
      { status: 500 }
    );
  }
}
