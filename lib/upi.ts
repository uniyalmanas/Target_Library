/**
 * Dynamic UPI Intent & QR Generator for LibraryOS
 * Compliant with NPCI (National Payments Corporation of India) UPI Deep-Linking Specs
 */

export const GENERIC_PLACEHOLDER_UPI = "library@upi";

export function getEffectiveUpiId(upiId?: string | null, slug?: string | null): string {
  if (upiId && upiId.trim().length > 0) return upiId.trim();
  if (slug === "target-library") return "targetlibrary@upi";
  return GENERIC_PLACEHOLDER_UPI;
}

export interface UpiPaymentDetails {
  upiId: string;
  payeeName: string;
  amount: number;
  note?: string;
  transactionRef?: string;
}

/**
 * Generates an NPCI compliant upi://pay URI.
 * On mobile devices (Android & iOS), clicking this link directly opens
 * Google Pay, PhonePe, Paytm, or BHIM with the payee and exact amount pre-filled.
 */
export function generateUpiIntentUrl({
  upiId,
  payeeName,
  amount,
  note = "Library Fee Payment",
  transactionRef,
}: UpiPaymentDetails): string {
  const cleanUpiId = (upiId || GENERIC_PLACEHOLDER_UPI).trim();
  const cleanName = (payeeName || "Study Library").trim();
  const cleanAmount = Number(amount) > 0 ? Number(amount).toFixed(2) : "0.00";
  const cleanNote = note.trim();
  const tr = transactionRef || `REF_${Date.now()}`;

  const params = new URLSearchParams({
    pa: cleanUpiId,
    pn: cleanName,
    am: cleanAmount,
    cu: "INR",
    tn: cleanNote,
    tr: tr,
  });

  return `upi://pay?${params.toString()}`;
}

/**
 * Generates a dynamic QR code URL encoding the exact UPI intent payload.
 * When scanned by PhonePe / GPay from a phone, the amount and payee are pre-filled.
 */
export function generateUpiQrCodeUrl(
  details: UpiPaymentDetails,
  size: number = 300
): string {
  const upiIntent = generateUpiIntentUrl(details);
  return `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&data=${encodeURIComponent(
    upiIntent
  )}`;
}

export interface DueFeeWhatsAppMessageParams {
  studentName: string;
  studentPhone?: string | null;
  seatNumber: number | string;
  shiftName?: string;
  daysOverdue?: number;
  expiryDate?: string;
  amountDue: number;
  libraryName: string;
  upiId: string;
  upiName?: string;
  digitalPassUrl?: string;
  premiumTierName?: string | null;
}

/**
 * Generates a clean, simple, and polite WhatsApp fee renewal reminder
 * with clear payment details and a direct QR code / online payment link.
 */
export interface SeatSectionForWhatsApp {
  name: string;
  from_seat: number;
  to_seat: number;
  restart_numbering?: boolean;
}

/**
 * Formats a seat number for WhatsApp messages.
 * Normal libraries keep the raw seat number; 1-N (restart_numbering) libraries
 * include the hall name and hall-local seat number (e.g. "Hall 2 • Seat #14").
 */
export function formatSeatForWhatsApp(
  seatNumber: number | string | null | undefined,
  sectionsConfig?: SeatSectionForWhatsApp[] | null,
  shiftType?: string | null
): number | string {
  if (shiftType === "floating" || seatNumber === 9999 || seatNumber === 0) {
    return "Floating Pass (Daily Vacancy Access)";
  }
  if (seatNumber === null || seatNumber === undefined || seatNumber === "") {
    return "—";
  }
  const rawSeat = Number(seatNumber);
  if (Number.isFinite(rawSeat) && Array.isArray(sectionsConfig) && sectionsConfig.length > 0) {
    const hall = sectionsConfig.find((s) => rawSeat >= s.from_seat && rawSeat <= s.to_seat);
    if (hall?.restart_numbering) {
      const localSeat = rawSeat - hall.from_seat + 1;
      return `${hall.name.trim()} • Seat #${localSeat}`;
    }
  }
  return seatNumber;
}

export function generateDueFeeWhatsAppMessage({
  studentName,
  seatNumber,
  shiftName,
  amountDue,
  libraryName,
  upiId,
  upiName,
  digitalPassUrl,
  premiumTierName,
}: DueFeeWhatsAppMessageParams): string {
  const cleanUpiId = (upiId || GENERIC_PLACEHOLDER_UPI).trim();
  const cleanLibName = (libraryName || "Study Library").trim();
  const cleanAmount = Number(amountDue) > 0 ? Number(amountDue) : 0;

  const seatDisplay =
    typeof seatNumber === "string" &&
    (seatNumber.toLowerCase().includes("seat") || seatNumber.toLowerCase().includes("floating"))
      ? seatNumber
      : `Seat #${seatNumber}`;

  // Direct QR Code fallback if no pass URL is provided
  const qrFallbackUrl = generateUpiQrCodeUrl(
    {
      upiId: cleanUpiId,
      payeeName: upiName || cleanLibName,
      amount: cleanAmount,
      note: `Fee ${seatDisplay} - ${cleanLibName}`,
    },
    300
  );

  const payUrl = digitalPassUrl || qrFallbackUrl;
  const shiftText = shiftName ? ` (${shiftName})` : "";
  const premiumText = premiumTierName ? ` [⭐ ${premiumTierName}]` : "";

  return `Dear *${studentName}*,

Your library fee of *₹${cleanAmount}* for *${seatDisplay}*${premiumText}${shiftText} is due for renewal.

📲 *Pay via UPI:*
• UPI ID: \`${cleanUpiId}\`
• Scan QR & Pay Online:
${payUrl}

Please complete the payment to keep your seat reserved. If already paid, kindly ignore this message.

Thank you,
*${cleanLibName}*`;
}
