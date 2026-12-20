import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { supabase } from "@/lib/supabase";
import { getLibraryBySlug } from "@/lib/tenant";
import { normalizePhone10 } from "@/lib/phone";
import {
  checkSharedRateLimit,
  recordSharedFailedAttempt,
  resetSharedRateLimit,
  getClientIp,
} from "@/lib/rateLimit";
import {
  createStudentSessionToken,
  setStudentSessionCookie,
  clearStudentSessionCookie,
  isValidStudentPin,
  getPublicReviewerName,
} from "@/lib/studentAuth";
import { isMissingSchemaError } from "@/lib/reviews";

export const dynamic = "force-dynamic";

interface MemberAuthRow {
  student_id: number;
  name: string;
  phone: string | null;
  email?: string | null;
  student_pin_hash?: string | null;
}

const PIN_RATE_OPTS = {
  windowMs: 15 * 60 * 1000,
  maxAttempts: 8,
  lockoutDurationMs: 15 * 60 * 1000,
};

export async function POST(
  req: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await params;
    const library = await getLibraryBySlug(slug);
    const body = (await req.json()) as {
      action?: string;
      access_token?: string;
      phone?: string;
      pin?: string;
      student_id?: number;
    };

    const action = body.action || "";
    const ip = getClientIp(req);

    // ─── A. GOOGLE SIGN-IN (Primary, ₹0 cost) ───
    if (action === "google_login") {
      if (!body.access_token) {
        return NextResponse.json({ error: "Missing Google access token." }, { status: 400 });
      }

      const { data: userData, error: userErr } = await supabase.auth.getUser(body.access_token);
      if (userErr || !userData?.user?.email) {
        return NextResponse.json(
          { error: userErr?.message || "Invalid or expired Google sign-in token." },
          { status: 401 }
        );
      }

      const verifiedEmail = userData.user.email.toLowerCase().trim();
      const requestedStudentId = body.student_id ? Number(body.student_id) : null;

      // 1. Check if this Google email is already linked to a member in this library
      const { data: linkedMembers, error: emailErr } = await supabase
        .from("members")
        .select("student_id, name, phone, email")
        .eq("library_id", library.id)
        .ilike("email", verifiedEmail)
        .order("student_id", { ascending: false });

      if (emailErr) {
        if (isMissingSchemaError(emailErr)) {
          return NextResponse.json(
            {
              error:
                "Student accounts need the one-time database migration (ADD_STUDENT_ACCOUNTS_AND_REVIEWS.sql) before signing in.",
            },
            { status: 503 }
          );
        }
        throw emailErr;
      }

      let matched: MemberAuthRow | null = null;
      if (linkedMembers && linkedMembers.length > 0) {
        matched =
          (requestedStudentId
            ? linkedMembers.find((m) => m.student_id === requestedStudentId)
            : linkedMembers[0]) || linkedMembers[0];
      }

      // 2. First-time Google login: link to existing member via registered 10-digit phone
      if (!matched) {
        const cleanPhone = normalizePhone10(body.phone || "");
        if (!cleanPhone || cleanPhone.length !== 10) {
          return NextResponse.json(
            {
              error: "Enter your registered 10-digit mobile number to link your Google account.",
              needsPhoneLink: true,
              email: verifiedEmail,
            },
            { status: 409 }
          );
        }

        const linkRateKey = `student_google_link_${ip}_${library.slug}`;
        const linkCheck = await checkSharedRateLimit(linkRateKey, PIN_RATE_OPTS);
        if (!linkCheck.allowed) {
          return NextResponse.json(
            { error: "Too many attempts. Please wait a few minutes and try again." },
            { status: 429 }
          );
        }

        const { data: phoneMembers, error: phoneErr } = await supabase
          .from("members")
          .select("student_id, name, phone, email")
          .eq("library_id", library.id)
          .or(`phone.eq.${cleanPhone},phone.ilike.%${cleanPhone}%`)
          .order("student_id", { ascending: false });

        if (phoneErr) throw phoneErr;

        if (!phoneMembers || phoneMembers.length === 0) {
          await recordSharedFailedAttempt(linkRateKey, PIN_RATE_OPTS);

          // Check if student has a pending Door QR admission request
          const { data: pending } = await supabase
            .from("admission_requests")
            .select("id, student_name, amount_paid, utr_number, status, created_at")
            .eq("library_id", library.id)
            .or(`student_phone.eq.${cleanPhone},student_phone.ilike.%${cleanPhone}%`)
            .order("created_at", { ascending: false })
            .limit(1);

          if (pending && pending.length > 0) {
            return NextResponse.json(
              {
                error: "Your admission request is still pending desk verification.",
                pendingAdmission: pending[0],
              },
              { status: 404 }
            );
          }

          return NextResponse.json(
            {
              error:
                "No student membership found with that mobile number in this library. Check your number or apply via Admission QR.",
              needsPhoneLink: true,
              email: verifiedEmail,
            },
            { status: 404 }
          );
        }

        // Handle family phone sharing (multiple students on one phone)
        if (phoneMembers.length > 1 && !requestedStudentId) {
          return NextResponse.json(
            {
              needsMemberSelection: true,
              email: verifiedEmail,
              members: phoneMembers.map((m) => ({
                student_id: m.student_id,
                displayName: getPublicReviewerName(m.name),
                hasLinkedEmail: Boolean(m.email),
              })),
            },
            { status: 409 }
          );
        }

        const candidate = requestedStudentId
          ? phoneMembers.find((m) => m.student_id === requestedStudentId)
          : phoneMembers[0];

        if (!candidate) {
          await recordSharedFailedAttempt(linkRateKey, PIN_RATE_OPTS);
          return NextResponse.json({ error: "Selected student record not found." }, { status: 404 });
        }

        if (candidate.email && candidate.email.toLowerCase().trim() !== verifiedEmail) {
          await recordSharedFailedAttempt(linkRateKey, PIN_RATE_OPTS);
          return NextResponse.json(
            {
              error:
                "This membership is already linked to a different Google account. Ask your library reception desk to update it if needed.",
            },
            { status: 403 }
          );
        }

        const { error: updateErr } = await supabase
          .from("members")
          .update({
            email: verifiedEmail,
            last_student_login_at: new Date().toISOString(),
          })
          .eq("library_id", library.id)
          .eq("student_id", candidate.student_id);

        if (updateErr) throw updateErr;
        await resetSharedRateLimit(linkRateKey);
        matched = { ...candidate, email: verifiedEmail };
      } else {
        await supabase
          .from("members")
          .update({ last_student_login_at: new Date().toISOString() })
          .eq("library_id", library.id)
          .eq("student_id", matched.student_id);
      }

      const token = createStudentSessionToken({
        libraryId: library.id,
        slug: library.slug,
        studentId: matched.student_id,
        memberName: matched.name,
        phone: matched.phone,
        email: verifiedEmail,
        authMethod: "google",
      });

      const res = NextResponse.json({
        success: true,
        student: {
          student_id: matched.student_id,
          name: matched.name,
          email: verifiedEmail,
          authMethod: "google",
        },
      });
      setStudentSessionCookie(res, token);
      return res;
    }

    // ─── B. PHONE + PIN LOGIN (Optional fallback, ₹0 cost) ───
    if (action === "pin_login") {
      const cleanPhone = normalizePhone10(body.phone || "");
      const rawPin = typeof body.pin === "string" ? body.pin.trim() : "";

      if (!cleanPhone || cleanPhone.length !== 10) {
        return NextResponse.json(
          { error: "Please enter a valid 10-digit mobile number." },
          { status: 400 }
        );
      }
      if (!isValidStudentPin(rawPin)) {
        return NextResponse.json(
          { error: "Please enter your 4 to 6 digit numeric PIN." },
          { status: 400 }
        );
      }

      const rateKey = `student_pin_${ip}_${library.slug}_${cleanPhone}`;
      const rateCheck = await checkSharedRateLimit(rateKey, PIN_RATE_OPTS);
      if (!rateCheck.allowed) {
        return NextResponse.json(
          { error: "Too many incorrect PIN attempts. Please try again in 15 minutes." },
          { status: 429, headers: { "Retry-After": String(rateCheck.retryAfterSeconds || 900) } }
        );
      }

      const { data: phoneMembers, error: phoneErr } = await supabase
        .from("members")
        .select("student_id, name, phone, email, student_pin_hash")
        .eq("library_id", library.id)
        .or(`phone.eq.${cleanPhone},phone.ilike.%${cleanPhone}%`)
        .order("student_id", { ascending: false });

      if (phoneErr) {
        if (isMissingSchemaError(phoneErr)) {
          return NextResponse.json(
            {
              error:
                "Student accounts need the one-time database migration (ADD_STUDENT_ACCOUNTS_AND_REVIEWS.sql) before signing in.",
            },
            { status: 503 }
          );
        }
        throw phoneErr;
      }

      if (!phoneMembers || phoneMembers.length === 0) {
        await recordSharedFailedAttempt(rateKey, PIN_RATE_OPTS);
        return NextResponse.json(
          { error: "Invalid mobile number or PIN." },
          { status: 401 }
        );
      }

      const membersWithPin = phoneMembers.filter((m) => Boolean(m.student_pin_hash));
      if (membersWithPin.length === 0) {
        return NextResponse.json(
          {
            error:
              "No PIN has been set for this account yet. Sign in with Google or ask your library reception desk to set a 4–6 digit PIN for you.",
          },
          { status: 401 }
        );
      }

      const requestedStudentId = body.student_id ? Number(body.student_id) : null;
      const candidates = requestedStudentId
        ? membersWithPin.filter((m) => m.student_id === requestedStudentId)
        : membersWithPin;

      let matched: MemberAuthRow | null = null;
      for (const candidate of candidates) {
        if (candidate.student_pin_hash && (await bcrypt.compare(rawPin, candidate.student_pin_hash))) {
          matched = candidate;
          break;
        }
      }

      if (!matched) {
        await recordSharedFailedAttempt(rateKey, PIN_RATE_OPTS);
        return NextResponse.json({ error: "Invalid mobile number or PIN." }, { status: 401 });
      }

      await resetSharedRateLimit(rateKey);
      await supabase
        .from("members")
        .update({ last_student_login_at: new Date().toISOString() })
        .eq("library_id", library.id)
        .eq("student_id", matched.student_id);

      const token = createStudentSessionToken({
        libraryId: library.id,
        slug: library.slug,
        studentId: matched.student_id,
        memberName: matched.name,
        phone: matched.phone,
        email: matched.email || null,
        authMethod: "pin",
      });

      const res = NextResponse.json({
        success: true,
        student: {
          student_id: matched.student_id,
          name: matched.name,
          email: matched.email || null,
          authMethod: "pin",
        },
      });
      setStudentSessionCookie(res, token);
      return res;
    }

    return NextResponse.json({ error: "Unsupported login action." }, { status: 400 });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Student sign-in failed." },
      { status: 500 }
    );
  }
}

export async function DELETE() {
  const res = NextResponse.json({ success: true });
  clearStudentSessionCookie(res);
  return res;
}
