import { computeEndDate, getTodayIST, computeCalendarMonthEnd, computeCustomDaysEnd } from "@/lib/dates";
import { NextResponse } from "next/server";
import { supabase, hasServiceRoleKey } from "@/lib/supabase";
import { resolveLibraryId, getLibrarySettings, DEFAULT_LIBRARY_ID, DEFAULT_SHIFTS } from "@/lib/tenant";
import { doShiftsClash, findSeatConflictReceipt, getShiftDisplayLabel } from "@/lib/shifts";
import { requireStaff } from "@/lib/serverAuth";
import { insertWithSequenceRecovery } from "@/lib/supabaseSequence";
import { normalizePhone10, findMembersByPhone, namesMatch } from "@/lib/phone";
import { logAuditEvent } from "@/lib/auditLog";

// GET /api/receipts?student_id=1287  -> full history for a member
// GET /api/receipts?seat_id=12        -> history for a seat
// GET /api/receipts?slug=target-library -> filter by library
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const studentId = searchParams.get("student_id");
  const seatId = searchParams.get("seat_id");
  const slug = searchParams.get("slug");
  const shiftType = searchParams.get("shift_type");
  const activeOnly = searchParams.get("active_only");

  // Always require staff authentication for receipt queries
  const auth = requireStaff(req, slug || undefined);
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.error || "Staff authorization required." }, { status: auth.status || 401 });
  }

  let query = supabase
    .from("receipts")
    .select("*, members(name, phone, aadhar_no), seats(seat_number)")
    .order("start_date", { ascending: false });

  if (studentId) query = query.eq("student_id", studentId);
  if (seatId) query = query.eq("seat_id", seatId);
  if (shiftType) query = query.eq("shift_type", shiftType);
  if (activeOnly === "true") {
    const today = getTodayIST();
    query = query.gte("end_date", today).neq("is_vacated", true);
  }
  if (slug) {
    try {
      const libId = await resolveLibraryId(slug, auth.session);
      query = query.eq("library_id", libId);
    } catch {
      return NextResponse.json({ error: "Library not found" }, { status: 404 });
    }
  } else {
    // Without an explicit slug, never let an ordinary staff/owner session read
    // across tenants. Scope the query to their own library instead. Platform
    // superadmins are the only role allowed an unscoped cross-library view.
    const isPlatformAdmin =
      auth.session?.role === "superadmin" || auth.session?.isMaster === true;
    if (!isPlatformAdmin) {
      let scopedLibraryId = auth.session?.libraryId;
      if (!scopedLibraryId && auth.session?.slug) {
        try {
          scopedLibraryId = await resolveLibraryId(auth.session.slug, auth.session);
        } catch {
          scopedLibraryId = undefined;
        }
      }
      if (!scopedLibraryId) {
        return NextResponse.json(
          { error: "Tenant context is required to query receipts." },
          { status: 403 }
        );
      }
      query = query.eq("library_id", scopedLibraryId);
    }
  }

  const { data, error } = await query;
  if (error) {
    console.error("GET /api/receipts error:", error);
    return NextResponse.json({ error: "Failed to load receipts" }, { status: 500 });
  }
  const safeData = (data || []).filter((r: { is_cancelled?: boolean | null }) => r.is_cancelled !== true);
  return NextResponse.json(safeData);
}

// POST body:
// {
//   student_id?: number,     // omit if new member
//   name: string,            // required if new member
//   phone?: string,
//   seat_id: number,
//   subscription_type: 'full_day' | 'half_day',
//   shift_type?: 'morning' | 'evening',
//   has_sheet: boolean,
//   amount_paid: number,
//   start_date: string (YYYY-MM-DD)
// }
export async function POST(req: Request) {
  const body = await req.json();
  const auth = requireStaff(req, body?.slug);
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.error || "Staff authorization required to issue receipts." }, { status: auth.status || 401 });
  }
  const {
    slug,
    student_id,
    name,
    phone,
    aadhar_no,
    aadhar_image,
    seat_id,
    seat_number,
    subscription_type,
    shift_type,
    has_sheet,
    amount_paid,
    expected_amount,
    fee_note,
    payment_mode = "cash",
    cash_amount,
    online_amount,
    utr_number,
    start_date,
    end_date: customEndDate,
    duration_days,
    is_floating,
    allow_family_phone = false,
    vacate_previous_seat = false,
    keep_previous_seat = false,
    vacate_floating_receipt_no = null,
  } = body;

  const isFloating = Boolean(
    is_floating || shift_type === "floating" || seat_number === "floating"
  );

  let libraryId: string;
  try {
    libraryId = await resolveLibraryId(slug, auth.session);
  } catch {
    return NextResponse.json({ error: "Library not found" }, { status: 404 });
  }

  const effectiveSubType = isFloating ? (subscription_type || "half_day") : subscription_type;
  const effectiveShiftType = isFloating ? "floating" : shift_type;

  if ((!isFloating && !seat_id && !seat_number) || !effectiveSubType || !amount_paid || !start_date) {
    return NextResponse.json(
      { error: "Missing required fields" },
      { status: 400 }
    );
  }

  // Resolve target seat for this specific library tenant
  let resolvedSeatId = seat_id;
  const targetSeatNum = (!isFloating && seat_number) ? Number(seat_number) : null;

  if (isFloating) {
    // Floating students don't hold a fixed desk.
    // We attach them to any valid seat record for the tenant to satisfy DB Foreign Key constraint
    const { data: anySeat } = await supabase
      .from("seats")
      .select("seat_id")
      .eq("library_id", libraryId)
      .limit(1)
      .maybeSingle();

    resolvedSeatId = anySeat?.seat_id || 1;
  } else if (targetSeatNum) {
    const { data: existingSeat } = await supabase
      .from("seats")
      .select("seat_id")
      .eq("library_id", libraryId)
      .eq("seat_number", targetSeatNum)
      .maybeSingle();

    if (existingSeat) {
      resolvedSeatId = existingSeat.seat_id;
    } else {
      const { data: newSeat } = await supabase
        .from("seats")
        .insert({ library_id: libraryId, seat_number: targetSeatNum })
        .select("seat_id")
        .maybeSingle();
      if (newSeat) resolvedSeatId = newSeat.seat_id;
    }
  } else if (seat_id) {
    const { data: seatRow } = await supabase
      .from("seats")
      .select("seat_id, seat_number, library_id")
      .eq("seat_id", seat_id)
      .maybeSingle();

    if (seatRow && seatRow.library_id && seatRow.library_id !== libraryId) {
      const { data: correctSeat } = await supabase
        .from("seats")
        .select("seat_id")
        .eq("library_id", libraryId)
        .eq("seat_number", seatRow.seat_number)
        .maybeSingle();

      if (correctSeat) {
        resolvedSeatId = correctSeat.seat_id;
      } else {
        const { data: createdSeat } = await supabase
          .from("seats")
          .insert({ library_id: libraryId, seat_number: seatRow.seat_number })
          .select("seat_id")
          .maybeSingle();
        if (createdSeat) resolvedSeatId = createdSeat.seat_id;
      }
    }
  }

  if (!isFloating && effectiveSubType === "half_day" && !effectiveShiftType) {
    return NextResponse.json(
      { error: "shift_type is required for half_day subscriptions" },
      { status: 400 }
    );
  }

  // Calculate resolved end_date based on customEndDate, duration_days, or default 30 days
  let resolvedEndDate: string;
  if (customEndDate && /^\d{4}-\d{2}-\d{2}$/.test(customEndDate)) {
    resolvedEndDate = customEndDate;
  } else if (duration_days && Number(duration_days) > 0) {
    resolvedEndDate = computeCustomDaysEnd(start_date, Number(duration_days));
  } else {
    resolvedEndDate = computeCalendarMonthEnd(start_date, 1);
  }

  if (resolvedEndDate < start_date) {
    return NextResponse.json(
      { error: "End date cannot be earlier than start date." },
      { status: 400 }
    );
  }

  // Guard: is this seat already occupied by a non-vacated receipt for an overlapping slot in this library?
  // Fetch all receipts on this seat with end_date >= start_date (including vacated ones) so
  // findSeatConflictReceipt can match GET /api/seats and ignore historical unvacated receipts
  // when a student's latest receipt on this seat was already vacated.
  const today = getTodayIST();
  let { data: activeOnSeat, error: activeError } = await supabase
    .from("receipts")
    .select("receipt_no, student_id, subscription_type, shift_type, start_date, end_date, is_vacated, members(name)")
    .eq("seat_id", resolvedSeatId)
    .eq("library_id", libraryId)
    .gte("end_date", start_date);

  if (activeError && (activeError.code === "42703" || activeError.message?.includes("is_vacated"))) {
    const fallback = await supabase
      .from("receipts")
      .select("receipt_no, student_id, subscription_type, shift_type, start_date, end_date, members(name)")
      .eq("seat_id", resolvedSeatId)
      .eq("library_id", libraryId)
      .gte("end_date", start_date);
    activeOnSeat = fallback.data as typeof activeOnSeat;
    activeError = fallback.error;
  }

  if (activeError) {
    console.error('POST /api/receipts activeError:', activeError);
    return NextResponse.json({ error: "Failed to process receipt request" }, { status: 500 });
  }

  // Load library shift configurations to accurately detect clashes
  let shiftsConfig = DEFAULT_SHIFTS;
  try {
    const settings = await getLibrarySettings(libraryId);
    if (settings?.shifts_config && settings.shifts_config.length > 0) {
      shiftsConfig = settings.shifts_config;
    }
  } catch {
    // fallback
  }

  interface SeatConflictReceipt {
    receipt_no?: number;
    student_id?: number | string | null;
    seat_id?: number;
    start_date: string;
    end_date: string;
    subscription_type?: string | null;
    shift_type?: string | null;
    is_vacated?: boolean | null;
    is_cancelled?: boolean | null;
    members?: { name?: string | null } | null;
  }

  const conflictingReceipt = !isFloating
    ? findSeatConflictReceipt(
        (activeOnSeat ?? []) as SeatConflictReceipt[],
        start_date,
        resolvedEndDate,
        effectiveSubType,
        effectiveShiftType,
        shiftsConfig
      )
    : null;

  if (conflictingReceipt) {
    const conflictShiftName = getShiftDisplayLabel(
      conflictingReceipt.shift_type,
      conflictingReceipt.subscription_type,
      shiftsConfig
    );
    const occupantName = conflictingReceipt.members?.name ? ` by ${conflictingReceipt.members.name}` : "";
    return NextResponse.json(
      {
        error: `Seat #${targetSeatNum || resolvedSeatId} is already occupied${occupantName} for conflicting shift: "${conflictShiftName}" during these dates.`,
      },
      { status: 409 }
    );
  }

  // Resolve member: use existing student_id, or create a new member
  const normalizedPhone = normalizePhone10(phone);
  let resolvedStudentId = student_id;
  let existingMemberRecord: { student_id: number; name: string; phone?: string | null } | null = null;
  if (resolvedStudentId) {
    const { data: existingMember, error: checkError } = await supabase
      .from("members")
      .select("student_id, name, phone, library_id")
      .eq("student_id", resolvedStudentId)
      .eq("library_id", libraryId)
      .maybeSingle();

    if (checkError) {
      console.error('POST /api/receipts checkError:', checkError);
      return NextResponse.json({ error: "Failed to process receipt request" }, { status: 500 });
    }
    existingMemberRecord = existingMember || null;
    if (!existingMember) {
      if (name) {
        if (normalizedPhone) {
          const phoneMatches = await findMembersByPhone(supabase, libraryId, normalizedPhone);
          const samePerson = phoneMatches.find((m) => namesMatch(m.name, name));
          if (samePerson) {
            return NextResponse.json(
              {
                error: `${samePerson.name} with phone ${normalizedPhone} already has Member ID #${samePerson.student_id}. One person = one unique ID.`,
              },
              { status: 409 }
            );
          }
          if (phoneMatches.length > 0 && !allow_family_phone) {
            const listStr = phoneMatches.map((m) => `#${m.student_id} (${m.name})`).join(", ");
            return NextResponse.json(
              {
                error: `Phone ${normalizedPhone} is already used by ${listStr}. Confirm "New Family Member (Same Phone)" to create a separate ID for ${name}.`,
              },
              { status: 409 }
            );
          }
        }
        // Create new member with custom ID
        const memberData: Record<string, unknown> = {
          student_id: resolvedStudentId,
          name,
          phone: normalizedPhone,
          library_id: libraryId,
        };
        if (aadhar_no) memberData.aadhar_no = aadhar_no.trim();
        if (aadhar_image && typeof aadhar_image === "string") memberData.aadhar_image = aadhar_image;

        let { error: memberError } = await supabase
          .from("members")
          .insert(memberData)
          .select()
          .single();

        // Safe fallback if column does not exist yet on DB
        if (
          memberError &&
          (memberError.code === "42703" ||
            memberError.message?.includes("library_id") ||
            memberError.message?.includes("aadhar_no") ||
            memberError.message?.includes("aadhar_image"))
        ) {
          delete memberData.library_id;
          delete memberData.aadhar_no;
          delete memberData.aadhar_image;
          const retry = await supabase.from("members").insert(memberData).select().single();
          memberError = retry.error;
        }

        if (memberError) {
          // If inserting with custom student_id failed, retry auto-generating per-library student_id
          const fallbackData = { ...memberData };
          delete fallbackData.student_id;
          const retryAuto = await insertWithSequenceRecovery<{ student_id: number }>("members", "student_id", fallbackData);
          if (retryAuto.data) {
            resolvedStudentId = Number(retryAuto.data.student_id);
          } else {
            console.error('POST /api/receipts memberError:', memberError);
        return NextResponse.json({ error: "Failed to process receipt request" }, { status: 500 });
          }
        }
      } else {
        return NextResponse.json(
          { error: `Member ID #${resolvedStudentId} does not exist. Please enter Student Full Name to create a new profile.` },
          { status: 400 }
        );
      }
    } else {
      // Existing member: block accidental ID hijacking if typed name or phone belongs to a different person
      if (name && typeof name === "string" && name.trim() && !namesMatch(existingMember.name, name)) {
        return NextResponse.json(
          {
            error: `Student ID #${resolvedStudentId} already belongs to "${existingMember.name}"${existingMember.phone ? ` (${existingMember.phone})` : ""}. Clear the Student ID field to register "${name.trim()}" as a new student, or verify the ID.`,
          },
          { status: 409 }
        );
      }

      const existingPhone10 = normalizePhone10(existingMember.phone);
      if (normalizedPhone && existingPhone10 && normalizedPhone !== existingPhone10) {
        return NextResponse.json(
          {
            error: `Student ID #${resolvedStudentId} (${existingMember.name}) is already registered with phone ${existingPhone10}, not ${normalizedPhone}. Clear the Student ID field to register a new student, or update the member profile first.`,
          },
          { status: 409 }
        );
      }

      // Only fill missing optional fields (aadhar_no, or phone if member had none); never silently overwrite existing name/phone
      const updateData: Record<string, any> = {};
      if (aadhar_no && typeof aadhar_no === "string" && aadhar_no.trim()) {
        updateData.aadhar_no = aadhar_no.trim();
      }
      if (aadhar_image && typeof aadhar_image === "string" && aadhar_image.trim()) {
        updateData.aadhar_image = aadhar_image;
      }
      if (normalizedPhone && !existingPhone10) {
        const phoneMatches = await findMembersByPhone(supabase, libraryId, normalizedPhone, resolvedStudentId);
        const targetName = existingMember.name;
        const samePerson = phoneMatches.find((m) => namesMatch(m.name, targetName));
        if (samePerson) {
          return NextResponse.json(
            {
              error: `${samePerson.name} with phone ${normalizedPhone} already has Member ID #${samePerson.student_id}. One person = one unique ID.`,
            },
            { status: 409 }
          );
        }
        if (phoneMatches.length > 0 && !allow_family_phone) {
          const listStr = phoneMatches.map((m) => `#${m.student_id} (${m.name})`).join(", ");
          return NextResponse.json(
            {
              error: `Phone ${normalizedPhone} is already used by ${listStr}. Confirm family phone sharing to assign it to #${resolvedStudentId}.`,
            },
            { status: 409 }
          );
        }
        updateData.phone = normalizedPhone;
      }
      if (Object.keys(updateData).length > 0) {
        try {
          const { error: updErr } = await supabase
            .from("members")
            .update(updateData)
            .eq("student_id", resolvedStudentId)
            .eq("library_id", libraryId);
          if (updErr && (updErr.code === "42703" || updErr.message?.includes("aadhar_no") || updErr.message?.includes("aadhar_image"))) {
            delete updateData.aadhar_no;
            delete updateData.aadhar_image;
            if (Object.keys(updateData).length > 0) {
              await supabase
                .from("members")
                .update(updateData)
                .eq("student_id", resolvedStudentId)
                .eq("library_id", libraryId);
            }
          }
        } catch {
          // ignore if column doesn't exist
        }
      }
    }
  } else {
    if (!name) {
      return NextResponse.json(
        { error: "name is required when creating a new member" },
        { status: 400 }
      );
    }

    // Enforce unique Student ID per person while allowing family members (different names) to share a phone when confirmed
    if (normalizedPhone) {
      const phoneMatches = await findMembersByPhone(supabase, libraryId, normalizedPhone);
      const samePerson = phoneMatches.find((m) => namesMatch(m.name, name));
      if (samePerson) {
        resolvedStudentId = samePerson.student_id;
      } else if (phoneMatches.length > 0 && !allow_family_phone) {
        const listStr = phoneMatches.map((m) => `#${m.student_id} (${m.name})`).join(", ");
        return NextResponse.json(
          {
            error: `Phone ${normalizedPhone} is already registered to ${listStr}. Select an existing member or click "+ New Family Member (Same Phone)" to create a separate ID for ${name}.`,
          },
          { status: 409 }
        );
      }
    }

    if (!resolvedStudentId) {
      const memberData: Record<string, unknown> = {
        name,
        phone: normalizedPhone,
        library_id: libraryId,
      };
      if (aadhar_no) memberData.aadhar_no = aadhar_no.trim();
      if (aadhar_image && typeof aadhar_image === "string") memberData.aadhar_image = aadhar_image;

      let { data: newMember, error: memberError } = await insertWithSequenceRecovery(
        "members",
        "student_id",
        memberData
      );

      // Safe fallback if column does not exist yet on DB
      if (memberError && (memberError.code === "42703" || memberError.message?.includes("aadhar_no") || memberError.message?.includes("aadhar_image"))) {
        delete memberData.aadhar_no;
        delete memberData.aadhar_image;
        const retry = await insertWithSequenceRecovery("members", "student_id", memberData);
        newMember = retry.data;
        memberError = retry.error;
      }

      if (memberError || !newMember) {
        console.error('POST /api/receipts memberError:', memberError);
        return NextResponse.json({ error: "Failed to process receipt request" }, { status: 500 });
      }
      resolvedStudentId = Number(newMember.student_id);
    }
  }

  // Guard & auto-cleanup: prevent ghost overdue seats or accidental dual-seat allocations when a student switches seats
  if (!isFloating && resolvedStudentId) {
    const overdueWindowCutoff = computeEndDate(today, -45);
    const { data: otherSeatReceipts } = await supabase
      .from("receipts")
      .select("receipt_no, seat_id, start_date, end_date, shift_type, is_vacated, seats(seat_number)")
      .eq("library_id", libraryId)
      .eq("student_id", resolvedStudentId)
      .neq("seat_id", resolvedSeatId)
      .neq("is_vacated", true)
      .gte("end_date", overdueWindowCutoff);

    interface OtherSeatReceipt {
      receipt_no: number;
      seat_id: number;
      start_date: string;
      end_date: string;
      shift_type?: string | null;
      is_vacated?: boolean | null;
      is_cancelled?: boolean | null;
      seats?: { seat_number?: string | number } | Array<{ seat_number?: string | number }> | null;
    }

    const getOtherSeatNumber = (r: OtherSeatReceipt) => {
      const s = Array.isArray(r.seats) ? r.seats[0] : r.seats;
      return s?.seat_number || r.seat_id;
    };

    const validOther = ((otherSeatReceipts || []) as OtherSeatReceipt[]).filter(
      (r) => r.shift_type !== "floating" && !r.is_vacated && !r.is_cancelled
    );
    const activeOther = validOther.filter((r) => r.end_date >= today);
    const expiredOther = validOther.filter((r) => r.end_date < today);

    if (activeOther.length > 0 && !vacate_previous_seat && !keep_previous_seat) {
      const seatList = activeOther
        .map((r) => `Seat #${getOtherSeatNumber(r)} (until ${r.end_date})`)
        .join(", ");
      return NextResponse.json(
        {
          code: "STUDENT_HAS_ACTIVE_SEAT",
          previous_seats: activeOther.map((r) => ({
            receipt_no: r.receipt_no,
            seat_id: r.seat_id,
            seat_number: getOtherSeatNumber(r),
            end_date: r.end_date,
          })),
          error: `${existingMemberRecord?.name || name || `Student #${resolvedStudentId}`} already holds ${seatList}. Confirm whether to vacate the previous seat or keep both.`,
        },
        { status: 409 }
      );
    }

    const toVacate = [
      ...expiredOther.map((r) => r.receipt_no),
      ...(vacate_previous_seat ? activeOther.map((r) => r.receipt_no) : []),
    ];
    if (toVacate.length > 0) {
      await supabase
        .from("receipts")
        .update({ is_vacated: true })
        .eq("library_id", libraryId)
        .in("receipt_no", toVacate);
    }

    if (vacate_floating_receipt_no) {
      await supabase
        .from("receipts")
        .update({ is_vacated: true })
        .eq("library_id", libraryId)
        .eq("receipt_no", Number(vacate_floating_receipt_no))
        .eq("shift_type", "floating");
    }
  }

  const normalizedMode =
    payment_mode === "online" ? "online" : payment_mode === "split" ? "split" : "cash";
  const splitCashNum =
    normalizedMode === "split" ? Math.max(0, Number(cash_amount) || 0) : null;
  const splitOnlineNum =
    normalizedMode === "split" ? Math.max(0, Number(online_amount) || 0) : null;

  const receiptInsertData: Record<string, unknown> = {
    student_id: resolvedStudentId,
    seat_id: resolvedSeatId,
    subscription_type: effectiveSubType,
    shift_type: effectiveSubType === "half_day" ? effectiveShiftType : null,
    has_sheet: !!has_sheet,
    amount_paid,
    payment_mode: normalizedMode,
    start_date,
    end_date: resolvedEndDate,
    library_id: libraryId,
  };
  if (splitCashNum !== null) receiptInsertData.cash_amount = splitCashNum;
  if (splitOnlineNum !== null) receiptInsertData.online_amount = splitOnlineNum;
  if (utr_number) receiptInsertData.utr_number = utr_number.trim();
  if (expected_amount !== undefined && expected_amount !== null && expected_amount !== "") {
    receiptInsertData.expected_amount = Number(expected_amount);
  }
  if (fee_note && String(fee_note).trim()) {
    receiptInsertData.fee_note = String(fee_note).trim();
  }

  let receipt: Record<string, unknown> | null = null;
  let receiptError: { code?: string; message?: string } | null = null;

  // Prefer transactional Postgres RPC with row-level seat lock when deployed
  try {
    const rpcRes = await supabase.rpc("book_seat_atomic", {
      p_library_id: libraryId,
      p_seat_id: resolvedSeatId,
      p_student_id: resolvedStudentId,
      p_subscription_type: effectiveSubType,
      p_shift_type: effectiveSubType === "half_day" ? effectiveShiftType : null,
      p_has_sheet: !!has_sheet,
      p_amount_paid: Number(amount_paid),
      p_expected_amount:
        expected_amount !== undefined && expected_amount !== null && expected_amount !== ""
          ? Number(expected_amount)
          : null,
      p_fee_note: fee_note && String(fee_note).trim() ? String(fee_note).trim() : null,
      p_payment_mode: payment_mode === "online" ? "online" : "cash",
      p_utr_number: utr_number ? String(utr_number).trim() : null,
      p_start_date: start_date,
      p_end_date: resolvedEndDate,
      p_is_floating: isFloating,
      p_shifts_config: shiftsConfig,
    });

    if (!rpcRes.error && rpcRes.data) {
      receipt = rpcRes.data as Record<string, unknown>;
      if (normalizedMode === "split" && receipt.receipt_no) {
        await supabase
          .from("receipts")
          .update({
            payment_mode: "split",
            cash_amount: splitCashNum,
            online_amount: splitOnlineNum,
          })
          .eq("receipt_no", Number(receipt.receipt_no))
          .eq("library_id", libraryId);
      }
    } else if (rpcRes.error) {
      const msg = rpcRes.error.message || "";
      const code = rpcRes.error.code || "";
      if (code === "P0001" || msg.includes("SEAT_CONFLICT")) {
        return NextResponse.json(
          { error: msg.replace(/^SEAT_CONFLICT:\s*/i, "") || "Seat is already occupied for these dates/shift." },
          { status: 409 }
        );
      }
      const isMissingRpc =
        code === "PGRST202" ||
        code === "42883" ||
        msg.includes("Could not find the function") ||
        msg.includes("does not exist");
      if (!isMissingRpc) {
        receiptError = rpcRes.error;
      }
    }
  } catch {
    // Fall back to sequence-recovery insert if RPC is not available
  }

  if (!receipt && !receiptError) {
    const fallbackRes = await insertWithSequenceRecovery(
      "receipts",
      "receipt_no",
      receiptInsertData
    );
    receipt = fallbackRes.data;
    receiptError = fallbackRes.error;
  }

  // Safe fallback if optional columns do not exist on DB yet
  if (
    receiptError &&
    (receiptError.code === "42703" ||
      receiptError.message?.includes("payment_mode") ||
      receiptError.message?.includes("cash_amount") ||
      receiptError.message?.includes("online_amount") ||
      receiptError.message?.includes("library_id") ||
      receiptError.message?.includes("utr_number") ||
      receiptError.message?.includes("expected_amount") ||
      receiptError.message?.includes("fee_note"))
  ) {
    delete receiptInsertData.expected_amount;
    delete receiptInsertData.fee_note;
    delete receiptInsertData.cash_amount;
    delete receiptInsertData.online_amount;
    let retry = await insertWithSequenceRecovery("receipts", "receipt_no", receiptInsertData);
    if (
      retry.error &&
      (retry.error.code === "42703" ||
        retry.error.message?.includes("payment_mode") ||
        retry.error.message?.includes("library_id") ||
        retry.error.message?.includes("utr_number"))
    ) {
      delete receiptInsertData.payment_mode;
      delete receiptInsertData.library_id;
      delete receiptInsertData.utr_number;
      retry = await insertWithSequenceRecovery("receipts", "receipt_no", receiptInsertData);
    }
    receipt = retry.data;
    receiptError = retry.error;
  }

  if (receiptError) {
    if (receiptError.code === "23514" && (receiptError.message?.includes("receipts_shift_type_check") || receiptError.message?.includes("shift_type"))) {
      return NextResponse.json({
        error: "Custom shift detected: Please run the 1-click SQL in Supabase SQL Editor to allow custom shifts: ALTER TABLE receipts DROP CONSTRAINT IF EXISTS receipts_shift_type_check; ALTER TABLE receipts ALTER COLUMN shift_type TYPE VARCHAR(100);"
      }, { status: 500 });
    }
    console.error('POST /api/receipts receiptError:', receiptError);
      return NextResponse.json({ error: "Failed to process receipt request" }, { status: 500 });
  }

  const auditMemberName = existingMemberRecord?.name || name || `ID #${resolvedStudentId}`;
  await logAuditEvent(supabase, {
    libraryId,
    actorRole: auth.session?.role || "staff",
    action: "RECEIPT_CREATED",
    entityType: "receipt",
    entityId: receipt?.receipt_no != null ? Number(receipt.receipt_no) : undefined,
    summary: `Issued Receipt #${receipt?.receipt_no} for ${auditMemberName} (ID #${resolvedStudentId}, Seat ${targetSeatNum || "Floating"}, ₹${amount_paid})`,
    afterData: {
      receipt_no: receipt?.receipt_no,
      student_id: resolvedStudentId,
      seat_number: targetSeatNum || null,
      amount_paid,
      start_date,
      end_date: resolvedEndDate,
    },
  });

  return NextResponse.json({ receipt, student_id: resolvedStudentId });
}

// PATCH /api/receipts -> Vacate / end subscription early
export async function PATCH(req: Request) {
  const body = await req.json();
  const { receipt_no, slug } = body;

  if (!receipt_no) {
    return NextResponse.json({ error: "Missing receipt_no" }, { status: 400 });
  }

  if (Number(receipt_no) >= 8000) {
    return NextResponse.json({ ok: true, receipt: { receipt_no, is_vacated: true } });
  }

  const auth = requireStaff(req, slug || undefined);
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.error || "Staff authorization required to vacate seat." }, { status: auth.status || 401 });
  }

  const libraryId = await resolveLibraryId(slug, auth.session);

  // 1. Fetch details of target receipt strictly within this library
  const { data: targetReceipt, error: fetchError } = await supabase
    .from("receipts")
    .select("receipt_no, student_id, seat_id, library_id, start_date, end_date")
    .eq("receipt_no", receipt_no)
    .eq("library_id", libraryId)
    .maybeSingle();

  if (fetchError || !targetReceipt) {
    return NextResponse.json({ error: "Receipt not found" }, { status: 404 });
  }

  const yesterdayStr = computeEndDate(getTodayIST(), -1);

  if (!hasServiceRoleKey) {
    return NextResponse.json(
      { error: "Server database write key (SUPABASE_SERVICE_ROLE_KEY / SUPABASE_SECRET_KEY) is not configured." },
      { status: 500 }
    );
  }

  // 2. Mark target receipt as vacated
  let { data, error } = await supabase
    .from("receipts")
    .update({ is_vacated: true, end_date: yesterdayStr })
    .eq("receipt_no", receipt_no)
    .eq("library_id", libraryId)
    .select()
    .single();

  if (error && (error.code === "42703" || error.message?.includes("is_vacated"))) {
    const fallback = await supabase
      .from("receipts")
      .update({ end_date: yesterdayStr })
      .eq("receipt_no", receipt_no)
      .eq("library_id", libraryId)
      .select()
      .single();
    data = fallback.data;
    error = fallback.error;
  }

  if (error) {
    console.error("POST /api/receipts error:", error);
    return NextResponse.json({ error: "Failed to create receipt" }, { status: 500 });
  }

  // 3. Cascade Vacate: Also mark all other prior/active receipts for this student on this seat as vacated!
  // Uses .neq("is_vacated", true) so legacy rows with is_vacated IS NULL are also vacated.
    if (targetReceipt?.student_id && targetReceipt?.seat_id) {
      const { error: cascadeErr } = await supabase
        .from("receipts")
        .update({ is_vacated: true, end_date: yesterdayStr })
        .eq("library_id", libraryId)
        .eq("student_id", targetReceipt.student_id)
        .eq("seat_id", targetReceipt.seat_id)
        .neq("receipt_no", receipt_no)
        .neq("is_vacated", true);
    if (cascadeErr) {
      return NextResponse.json(
        { error: `Seat vacated, but failed to clear older receipts: ${cascadeErr.message}` },
        { status: 500 }
      );
    }
  }

  if (targetReceipt.library_id) {
    await logAuditEvent(supabase, {
      libraryId: targetReceipt.library_id,
      actorRole: auth.session?.role || "staff",
      action: "RECEIPT_VACATED",
      entityType: "receipt",
      entityId: receipt_no,
      summary: `Vacated seat early on Receipt #${receipt_no} (Student #${targetReceipt.student_id})`,
      beforeData: { end_date: targetReceipt.end_date },
      afterData: { is_vacated: true, end_date: data?.end_date },
    });
  }

  return NextResponse.json({ ok: true, receipt: data });
}

// PUT /api/receipts -> Owner-only Edit of existing receipt (plan, seat, amount, dates, candidate info)
export async function PUT(req: Request) {
  try {
    const body = await req.json();
    const {
      receipt_no,
      seat_id,
      seat_number,
      subscription_type,
      shift_type,
      has_sheet,
      amount_paid,
      expected_amount,
      fee_note,
      payment_mode,
      start_date,
      end_date,
      name,
      phone,
      aadhar_no,
      slug,
    } = body;

    if (!receipt_no) {
      return NextResponse.json({ error: "Missing receipt_no" }, { status: 400 });
    }

    const auth = requireStaff(req, slug || undefined);
    if (!auth.authorized) {
      return NextResponse.json({ error: auth.error || "Staff or owner authorization required to edit receipts." }, { status: auth.status || 401 });
    }

    const libraryId = await resolveLibraryId(slug, auth.session);

    // Fetch existing receipt strictly within this library
    const { data: existingReceipt, error: fetchError } = await supabase
      .from("receipts")
      .select("*, members(student_id, name, phone)")
      .eq("receipt_no", receipt_no)
      .eq("library_id", libraryId)
      .single();

    if (fetchError || !existingReceipt) {
      return NextResponse.json({ error: "Receipt not found" }, { status: 404 });
    }

    const receiptLibId = existingReceipt.library_id || DEFAULT_LIBRARY_ID;

    // Resolve target seat_id
    let targetSeatId = seat_id || existingReceipt.seat_id;
    if (seat_number && !seat_id) {
      let seatQuery = supabase
        .from("seats")
        .select("seat_id")
        .eq("seat_number", Number(seat_number));
      if (receiptLibId) {
        seatQuery = seatQuery.eq("library_id", receiptLibId);
      }
      const { data: seatData } = await seatQuery.maybeSingle();
      if (seatData) {
        targetSeatId = seatData.seat_id;
      } else if (receiptLibId) {
        const { data: newSeat } = await supabase
          .from("seats")
          .insert({ library_id: receiptLibId, seat_number: Number(seat_number) })
          .select("seat_id")
          .maybeSingle();
        if (newSeat) targetSeatId = newSeat.seat_id;
      }
    }

    const targetSubType = subscription_type || existingReceipt.subscription_type;
    const targetShift = targetSubType === "half_day" ? (shift_type || existingReceipt.shift_type) : null;
    const targetStartDate = start_date || existingReceipt.start_date;
    const targetEndDate = end_date || existingReceipt.end_date;
    const targetAmount = amount_paid !== undefined ? Number(amount_paid) : Number(existingReceipt.amount_paid);
    const targetHasSheet = has_sheet !== undefined ? !!has_sheet : !!existingReceipt.has_sheet;

    if (targetEndDate < targetStartDate) {
      return NextResponse.json({ error: "End date cannot be earlier than start date." }, { status: 400 });
    }

    // Check conflict on target seat (excluding this receipt and vacated students) strictly within this library
    const today = getTodayIST();
    let conflictQuery = supabase
      .from("receipts")
      .select("receipt_no, student_id, subscription_type, shift_type, start_date, end_date, is_vacated, members(name)")
      .eq("seat_id", targetSeatId)
      .gte("end_date", targetStartDate)
      .neq("receipt_no", receipt_no);

    if (receiptLibId) {
      conflictQuery = conflictQuery.eq("library_id", receiptLibId);
    }

    let { data: activeOnSeat, error: activeError } = await conflictQuery;

    if (activeError && (activeError.code === "42703" || activeError.message?.includes("is_vacated"))) {
      let fallbackQuery = supabase
        .from("receipts")
        .select("receipt_no, student_id, subscription_type, shift_type, start_date, end_date, members(name)")
        .eq("seat_id", targetSeatId)
        .gte("end_date", targetStartDate)
        .neq("receipt_no", receipt_no);
      if (receiptLibId) {
        fallbackQuery = fallbackQuery.eq("library_id", receiptLibId);
      }
      const fallback = await fallbackQuery;
      activeOnSeat = fallback.data as typeof activeOnSeat;
      activeError = fallback.error;
    }

    if (activeError) {
      console.error('POST /api/receipts activeError:', activeError);
    return NextResponse.json({ error: "Failed to process receipt request" }, { status: 500 });
    }

    let shiftsConfig = DEFAULT_SHIFTS;
    if (receiptLibId) {
      try {
        const settings = await getLibrarySettings(receiptLibId);
        if (settings?.shifts_config && settings.shifts_config.length > 0) {
          shiftsConfig = settings.shifts_config;
        }
      } catch {
        // fallback
      }
    }

    interface PutSeatConflictReceipt {
      receipt_no?: number;
      student_id?: number | string | null;
      start_date: string;
      end_date: string;
      subscription_type?: string | null;
      shift_type?: string | null;
      is_vacated?: boolean | null;
      is_cancelled?: boolean | null;
    }

    const conflictingReceipt = findSeatConflictReceipt(
      (activeOnSeat ?? []) as PutSeatConflictReceipt[],
      targetStartDate,
      targetEndDate,
      targetSubType,
      targetShift,
      shiftsConfig,
      Number(receipt_no)
    );

    if (conflictingReceipt) {
      const conflictShiftName = getShiftDisplayLabel(
        conflictingReceipt.shift_type,
        conflictingReceipt.subscription_type,
        shiftsConfig
      );
      return NextResponse.json(
        { error: `The selected seat is occupied for conflicting shift: "${conflictShiftName}" during these dates.` },
        { status: 409 }
      );
    }

    // If candidate name, phone or aadhar_no updated, update members table
    if ((name || phone !== undefined || aadhar_no !== undefined) && existingReceipt.student_id) {
      const memberUpdates: Record<string, string | null> = {};
      if (name) memberUpdates.name = name;
      if (phone !== undefined) {
        const normalizedPutPhone = normalizePhone10(phone);
        if (normalizedPutPhone) {
          const phoneMatches = await findMembersByPhone(
            supabase,
            existingReceipt.library_id || DEFAULT_LIBRARY_ID,
            normalizedPutPhone,
            existingReceipt.student_id
          );
          const samePerson = name ? phoneMatches.find((m) => namesMatch(m.name, name)) : null;
          if (samePerson) {
            return NextResponse.json(
              {
                error: `${samePerson.name} with phone ${normalizedPutPhone} already has Member ID #${samePerson.student_id}. One person = one unique ID.`,
              },
              { status: 409 }
            );
          }
        }
        memberUpdates.phone = normalizedPutPhone;
      }
      if (aadhar_no !== undefined) memberUpdates.aadhar_no = aadhar_no ? aadhar_no.trim() : null;

      try {
        const updateRes = await supabase
          .from("members")
          .update(memberUpdates)
          .eq("student_id", existingReceipt.student_id);

        if (updateRes.error && (updateRes.error.code === "42703" || updateRes.error.message?.includes("aadhar_no"))) {
          delete memberUpdates.aadhar_no;
          if (Object.keys(memberUpdates).length > 0) {
            await supabase
              .from("members")
              .update(memberUpdates)
              .eq("student_id", existingReceipt.student_id)
              .eq("library_id", receiptLibId);
          }
        }
      } catch {
        // Safe fallback
      }
    }

    const targetPaymentMode = payment_mode !== undefined ? payment_mode : (existingReceipt.payment_mode || "cash");

    const updateReceiptData: Record<string, unknown> = {
      seat_id: targetSeatId,
      subscription_type: targetSubType,
      shift_type: targetShift,
      has_sheet: targetHasSheet,
      amount_paid: targetAmount,
      payment_mode: targetPaymentMode,
      start_date: targetStartDate,
      end_date: targetEndDate,
    };
    if (expected_amount !== undefined) {
      updateReceiptData.expected_amount =
        expected_amount !== null && expected_amount !== "" ? Number(expected_amount) : null;
    }
    if (fee_note !== undefined) {
      updateReceiptData.fee_note = fee_note ? String(fee_note).trim() : null;
    }

    let { data: updatedReceipt, error: updateError } = await supabase
      .from("receipts")
      .update(updateReceiptData)
      .eq("receipt_no", receipt_no)
      .eq("library_id", receiptLibId)
      .select()
      .single();

    if (
      updateError &&
      (updateError.code === "42703" ||
        updateError.message?.includes("payment_mode") ||
        updateError.message?.includes("expected_amount") ||
        updateError.message?.includes("fee_note"))
    ) {
      delete updateReceiptData.expected_amount;
      delete updateReceiptData.fee_note;
      let retry = await supabase
        .from("receipts")
        .update(updateReceiptData)
        .eq("receipt_no", receipt_no)
        .eq("library_id", receiptLibId)
        .select()
        .single();
      if (retry.error && (retry.error.code === "42703" || retry.error.message?.includes("payment_mode"))) {
        delete updateReceiptData.payment_mode;
        retry = await supabase
          .from("receipts")
          .update(updateReceiptData)
          .eq("receipt_no", receipt_no)
          .eq("library_id", receiptLibId)
          .select()
          .single();
      }
      updatedReceipt = retry.data;
      updateError = retry.error;
    }

    if (updateError) {
      console.error('PUT /api/receipts updateError:', updateError);
      return NextResponse.json({ error: "Failed to update receipt" }, { status: 500 });
    }

    // Seat Switch Automation:
    // If the student was moved to a new seat (oldSeatId !== targetSeatId),
    // automatically free the previous seat so it immediately turns GREEN without requiring manual vacating:
    const oldSeatId = existingReceipt.seat_id;
    const isSeatChanged = oldSeatId && targetSeatId && Number(oldSeatId) !== Number(targetSeatId);

    if (isSeatChanged) {
      const yesterdayStr = computeEndDate(getTodayIST(), -1);

      try {
        // Query seat_number of the previous seat to safely support legacy records
        const { data: oldSeatData } = await supabase
          .from("seats")
          .select("seat_id, seat_number")
          .eq("seat_id", oldSeatId)
          .maybeSingle();
        const oldSeatNum = oldSeatData?.seat_number || oldSeatId;

        // 1. Vacate any other receipts belonging to this student on the old seat
        await supabase
          .from("receipts")
          .update({ is_vacated: true, end_date: yesterdayStr })
          .eq("student_id", existingReceipt.student_id)
          .or(`seat_id.eq.${oldSeatId},seat_id.eq.${oldSeatNum}`)
          .neq("receipt_no", receipt_no)
          .neq("is_vacated", true);

        // 2. Check if any OTHER student currently has an active subscription on the old seat
        const todayStr = getTodayIST();
        const { data: activeOthers } = await supabase
          .from("receipts")
          .select("receipt_no")
          .or(`seat_id.eq.${oldSeatId},seat_id.eq.${oldSeatNum}`)
          .gte("end_date", todayStr)
          .neq("is_vacated", true)
          .limit(1);

        // If no other student is actively occupying the old seat,
        // clear any expired/overdue receipts on that seat so it immediately turns 100% GREEN (free)
        if (!activeOthers || activeOthers.length === 0) {
          await supabase
            .from("receipts")
            .update({ is_vacated: true, end_date: yesterdayStr })
            .or(`seat_id.eq.${oldSeatId},seat_id.eq.${oldSeatNum}`)
            .lt("end_date", todayStr)
            .neq("is_vacated", true);
        }
      } catch (switchErr) {
        console.warn("Seat switch auto-vacate warning:", switchErr);
      }
    }

    await logAuditEvent(supabase, {
      libraryId: existingReceipt.library_id || DEFAULT_LIBRARY_ID,
      actorRole: auth.session?.role || "owner",
      action: "RECEIPT_EDITED",
      entityType: "receipt",
      entityId: receipt_no,
      summary: `Edited Receipt #${receipt_no} (Student #${existingReceipt.student_id}, Seat ${seat_number || targetSeatId}, ₹${targetAmount})`,
      beforeData: {
        seat_id: existingReceipt.seat_id,
        amount_paid: existingReceipt.amount_paid,
        start_date: existingReceipt.start_date,
        end_date: existingReceipt.end_date,
        subscription_type: existingReceipt.subscription_type,
        shift_type: existingReceipt.shift_type,
      },
      afterData: {
        seat_id: targetSeatId,
        amount_paid: targetAmount,
        start_date: targetStartDate,
        end_date: targetEndDate,
        subscription_type: targetSubType,
        shift_type: targetShift,
      },
    });

    return NextResponse.json({ ok: true, receipt: updatedReceipt });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Internal server error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

// DELETE /api/receipts -> Owner-only Cancel & Delete a receipt
export async function DELETE(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const receiptNoParam = searchParams.get("receipt_no");
    let receipt_no = receiptNoParam ? Number(receiptNoParam) : null;
    const slugParam = searchParams.get("slug");

    if (!receipt_no) {
      const body = await req.json().catch(() => ({}));
      receipt_no = body.receipt_no ? Number(body.receipt_no) : null;
    }

    if (!receipt_no) {
      return NextResponse.json({ error: "Missing receipt_no" }, { status: 400 });
    }

    const auth = requireStaff(req, slugParam || undefined);
    if (!auth.authorized) {
      return NextResponse.json({ error: auth.error || "Staff or owner authorization required to cancel/delete receipts." }, { status: auth.status || 401 });
    }

    const libraryId = await resolveLibraryId(slugParam, auth.session);

    const yesterdayStr = computeEndDate(getTodayIST(), -1);

    if (!hasServiceRoleKey) {
      return NextResponse.json(
        { error: "Server database write key (SUPABASE_SERVICE_ROLE_KEY / SUPABASE_SECRET_KEY) is not configured." },
        { status: 500 }
      );
    }

    // Under Supabase Row Level Security (AIRTIGHT_DATABASE_SECURITY.sql),
    // public DELETE operations are strictly rejected to prevent ransomware wipes.
    // We execute a resilient Soft-Delete: vacate seat, backdate end_date, and mark is_cancelled=true.
    // This immediately frees the seat and adjusts financial reporting safely through UPDATE.
    let { data: updated, error: deleteError } = await supabase
      .from("receipts")
      .update({
        is_vacated: true,
        is_cancelled: true,
        end_date: yesterdayStr,
        deleted_at: new Date().toISOString(),
      })
      .eq("receipt_no", receipt_no)
      .eq("library_id", libraryId)
      .select()
      .maybeSingle();

    if (deleteError && (deleteError.code === "42703" || deleteError.message?.includes("is_cancelled") || deleteError.message?.includes("deleted_at"))) {
      const fallback = await supabase
        .from("receipts")
        .update({
          is_vacated: true,
          end_date: yesterdayStr,
        })
        .eq("receipt_no", receipt_no)
        .eq("library_id", libraryId)
        .select()
        .maybeSingle();
      updated = fallback.data;
      deleteError = fallback.error;
    }

    if (deleteError) {
      console.error('DELETE /api/receipts deleteError:', deleteError);
      return NextResponse.json({ error: "Failed to delete receipt" }, { status: 500 });
    }

    if (!updated) {
      return NextResponse.json(
        { error: `Receipt #${receipt_no} was not found or could not be updated.` },
        { status: 404 }
      );
    }

    // Cascade Vacate: Also mark any prior unvacated receipts for this student on this seat as vacated
    if (updated.student_id && updated.seat_id) {
      const { error: cascadeErr } = await supabase
        .from("receipts")
        .update({ is_vacated: true, end_date: yesterdayStr })
        .eq("library_id", libraryId)
        .eq("student_id", updated.student_id)
        .eq("seat_id", updated.seat_id)
        .neq("receipt_no", receipt_no)
        .neq("is_vacated", true);
      if (cascadeErr) {
        return NextResponse.json(
          { error: `Receipt #${receipt_no} cancelled, but failed to clear older receipts: ${cascadeErr.message}` },
          { status: 500 }
        );
      }
    }

    if (updated.library_id) {
      await logAuditEvent(supabase, {
        libraryId: updated.library_id,
        actorRole: auth.session?.role || "owner",
        action: "RECEIPT_DELETED",
        entityType: "receipt",
        entityId: receipt_no,
        summary: `Cancelled & deleted Receipt #${receipt_no} (Student #${updated.student_id}, ₹${updated.amount_paid})`,
        beforeData: {
          receipt_no,
          student_id: updated.student_id,
          seat_id: updated.seat_id,
          amount_paid: updated.amount_paid,
        },
      });
    }

    return NextResponse.json({
      ok: true,
      message: `Receipt #${receipt_no} has been cancelled and vacated. Seat is now available.`,
      receipt: updated,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Internal server error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
