import { getTodayIST } from "@/lib/dates";
import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { formatSeatForWhatsApp, generateDueFeeWhatsAppMessage } from "@/lib/upi";
import { resolvePremiumSeatForNumber } from "@/lib/premiumSeats";
import { WebsiteConfig } from "@/lib/types";
import { getLibraryBySlug, getLibrarySettings, resolveLibraryId, DEFAULT_LIBRARY_ID, DEFAULT_SHIFTS } from "@/lib/tenant";
import { getShiftDisplayLabel } from "@/lib/shifts";
import { requireStaff } from "@/lib/serverAuth";
import { SITE_URL } from "@/lib/site";
import { createReceiptPassToken } from "@/lib/receiptAccess";

// POST /api/send-whatsapp
// Body: { receipt_no: number, type?: "receipt" | "due_reminder", slug?: string }
export async function POST(req: Request) {
  try {
    const { receipt_no, type = "receipt", slug } = await req.json();

    if (!receipt_no) {
      return NextResponse.json({ error: "Missing receipt_no" }, { status: 400 });
    }

    const auth = requireStaff(req, slug || undefined);
    if (!auth.authorized) {
      return NextResponse.json({ error: auth.error || "Staff authorization required to dispatch notifications" }, { status: auth.status || 401 });
    }

    const libraryId = await resolveLibraryId(slug, auth.session);

    // Fetch receipt, member and seat info strictly within this library
    let { data: receipt, error: fetchError } = await supabase
      .from("receipts")
      .select(`
        receipt_no,
        subscription_type,
        shift_type,
        has_sheet,
        amount_paid,
        payment_mode,
        start_date,
        end_date,
        library_id,
        members (name, phone),
        seats (seat_number)
      `)
      .eq("receipt_no", receipt_no)
      .eq("library_id", libraryId)
      .single();

    if (fetchError && (fetchError.code === "42703" || fetchError.message?.includes("payment_mode") || fetchError.message?.includes("library_id"))) {
      const retry = await supabase
        .from("receipts")
        .select(`
          receipt_no,
          subscription_type,
          shift_type,
          has_sheet,
          amount_paid,
          start_date,
          end_date,
          members (name, phone),
          seats (seat_number)
        `)
        .eq("receipt_no", receipt_no)
        .eq("library_id", libraryId)
        .single();
      receipt = retry.data as any;
      fetchError = retry.error;
    }

    if (fetchError || !receipt) {
      return NextResponse.json({ error: fetchError?.message || "Receipt not found" }, { status: 404 });
    }

    const member = receipt.members as any;
    const seat = receipt.seats as any;

    if (!member || !member.phone) {
      return NextResponse.json({ error: "Member phone number is missing. Cannot send WhatsApp." }, { status: 400 });
    }

    // Resolve library branding and UPI configurations
    let libraryName = "Library Desk";
    let upiId = "";
    let upiName = "";
    let shiftsConfig = DEFAULT_SHIFTS;
    let sectionsConfig: any[] = [];
    let websiteConfig: WebsiteConfig | null = null;

    const targetLibId = (receipt as any).library_id;
    if (slug) {
      try {
        const lib = await getLibraryBySlug(slug);
        if (lib) {
          libraryName = lib.name || libraryName;
          upiId = lib.upi_id || upiId;
          upiName = lib.upi_name || lib.name || upiName;
        }
        const setts = await getLibrarySettings(lib.id);
        if (setts?.shifts_config && setts.shifts_config.length > 0) {
          shiftsConfig = setts.shifts_config;
        }
        if (Array.isArray(setts?.sections_config)) {
          sectionsConfig = setts.sections_config;
        }
        if (setts?.website_config && typeof setts.website_config === "object") {
          websiteConfig = setts.website_config;
        }
      } catch {
        // fallback
      }
    } else if (targetLibId) {
      try {
        const { data: libData } = await supabase
          .from("libraries")
          .select("name, upi_id, upi_name")
          .eq("id", targetLibId)
          .maybeSingle();
        if (libData) {
          libraryName = libData.name || libraryName;
          upiId = libData.upi_id || upiId;
          upiName = libData.upi_name || libData.name || upiName;
        }
        const setts = await getLibrarySettings(targetLibId);
        if (setts?.shifts_config && setts.shifts_config.length > 0) {
          shiftsConfig = setts.shifts_config;
        }
        if (Array.isArray(setts?.sections_config)) {
          sectionsConfig = setts.sections_config;
        }
        if (setts?.website_config && typeof setts.website_config === "object") {
          websiteConfig = setts.website_config;
        }
      } catch {
        // fallback
      }
    }

    const isFloating = receipt.shift_type === "floating" || seat?.seat_number === 9999;
    const shiftLabel = isFloating
      ? "Floating Pass (Daily Vacancy Access)"
      : getShiftDisplayLabel(
          receipt.shift_type,
          receipt.subscription_type,
          shiftsConfig
        );

    const seatDisplay = formatSeatForWhatsApp(
      seat?.seat_number,
      sectionsConfig,
      receipt.shift_type
    );
    const matchedPremiumTier = !isFloating
      ? resolvePremiumSeatForNumber(seat?.seat_number, websiteConfig, sectionsConfig)
      : null;

    const paymentLabel = receipt.payment_mode === "online" ? "Online (UPI)" : "Cash";

    // Build the pass URL from trusted server config, never from a client-supplied
    // Origin header (which would let a caller poison links sent to students).
    const passSlug = (slug || auth.session?.slug || "").trim();
    const passToken = passSlug ? createReceiptPassToken(receipt.receipt_no, passSlug) : "";
    const digitalPassUrl = `${SITE_URL}/receipts/${receipt.receipt_no}${passToken ? `?t=${encodeURIComponent(passToken)}` : ""}`;

    let messageText = "";

    if (type === "due_reminder") {
      const today = getTodayIST();
      const todayTime = new Date(`${today}T00:00:00`).getTime();
      const endTime = new Date(`${receipt.end_date}T00:00:00`).getTime();
      const daysOverdue = Math.max(0, Math.ceil((todayTime - endTime) / (1000 * 60 * 60 * 24)));

      messageText = generateDueFeeWhatsAppMessage({
        studentName: member.name,
        studentPhone: member.phone,
        seatNumber: seatDisplay,
        shiftName: shiftLabel,
        daysOverdue,
        expiryDate: receipt.end_date,
        amountDue: matchedPremiumTier ? matchedPremiumTier.price : receipt.amount_paid,
        libraryName,
        upiId,
        upiName,
        digitalPassUrl,
        premiumTierName: matchedPremiumTier?.name || null,
      });
    } else {
      // Format standard receipt message text
      messageText = `${libraryName}
Receipt No: ${receipt.receipt_no}
Name: ${member.name}
Seat No: ${seatDisplay}${matchedPremiumTier ? `\nPremium Seat: ⭐ ${matchedPremiumTier.name} (₹${matchedPremiumTier.price}/mo)` : ""}
Type: ${shiftLabel}
Sheet Addon: ${receipt.has_sheet && !isFloating ? "Yes" : "No"}
Amount Paid: Rs ${receipt.amount_paid} (${paymentLabel})
Start Date: ${receipt.start_date}
Valid till: ${receipt.end_date}

Click below to view/print your Digital Membership Pass & Invoice:
${digitalPassUrl}

Thank you for choosing ${libraryName}!`;
    }

    // Read provider credentials from environment variables
    const instanceId = process.env.ULTRAMSG_INSTANCE_ID;
    const token = process.env.ULTRAMSG_TOKEN;

    const cleanPhone = member.phone.replace(/\D/g, "");
    const formattedPhone = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;

    const encodedText = encodeURIComponent(messageText);
    const waUrl = `https://wa.me/${formattedPhone}?text=${encodedText}`;

    if (instanceId && token) {
      console.log(`Sending live background WhatsApp message to ${formattedPhone} via UltraMsg...`);

      const res = await fetch(`https://api.ultramsg.com/${instanceId}/messages/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          token: token,
          to: formattedPhone,
          body: messageText,
        }),
      });

      const resText = await res.text();
      if (!res.ok) {
        console.error("UltraMsg API error response:", resText);
        // Graceful fallback to wa.me if provider errors
        return NextResponse.json({
          success: true,
          live: false,
          wa_url: waUrl,
          message: "Third-party gateway busy. Use free direct WhatsApp link.",
          payload: { to: formattedPhone, text: messageText },
        });
      }

      console.log("UltraMsg message dispatched successfully.");
      return NextResponse.json({
        success: true,
        live: true,
        wa_url: waUrl,
        message: "Live message sent successfully.",
      });
    } else {
      // 100% Free wa.me direct fallback mode
      console.log(`--- WHATSAPP DIRECT MODE (Zero cost wa.me link ready) ---`);
      console.log(`To: +${formattedPhone}`);
      console.log(`Link: ${waUrl}`);
      console.log(`--------------------------------------------------------`);

      return NextResponse.json({
        success: true,
        live: false,
        simulated: true,
        wa_url: waUrl,
        message: "Direct WhatsApp link ready (₹0 free dispatch).",
        payload: {
          to: formattedPhone,
          text: messageText,
        },
      });
    }
  } catch (error: unknown) {
    console.error("POST /api/send-whatsapp error:", error);
    return NextResponse.json({ error: "Failed to dispatch WhatsApp message" }, { status: 500 });
  }
}
