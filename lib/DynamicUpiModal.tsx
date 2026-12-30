"use client";

import { useState, useEffect } from "react";
import { generateUpiIntentUrl, generateUpiQrCodeUrl, generateDueFeeWhatsAppMessage } from "./upi";
import { receiptAbsoluteUrl } from "./publicReceiptUrl";

interface DynamicUpiModalProps {
  isOpen: boolean;
  onClose: () => void;
  candidate: {
    receipt_no: number;
    student_id: number;
    student_name: string;
    student_phone: string | null;
    seat_number: number;
    seat_label?: string;
    shift_type: string | null;
    subscription_type: "full_day" | "half_day";
    amount_paid: number;
    end_date: string;
    days_overdue: number;
  };
  library: {
    name: string;
    slug: string;
    upi_id: string;
    upi_name?: string;
  };
  shiftLabel: string;
}

export default function DynamicUpiModal({
  isOpen,
  onClose,
  candidate,
  library,
  shiftLabel,
}: DynamicUpiModalProps) {
  const [copied, setCopied] = useState(false);
  const [copiedQr, setCopiedQr] = useState(false);
  const [copyingQr, setCopyingQr] = useState(false);
  const [sharingQr, setSharingQr] = useState(false);
  const [copiedMsg, setCopiedMsg] = useState(false);

  // Close on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  if (!isOpen) return null;

  const upiId = library.upi_id || (library.slug === "target-library" ? "targetlibrary@upi" : "library@upi");
  const payeeName = library.upi_name || library.name;
  const amount = candidate.amount_paid;
  const cleanPhone = candidate.student_phone
    ? candidate.student_phone.replace(/[^0-9]/g, "").slice(-10)
    : "";

  // 1. Generate deep link intent URL for UPI mobile apps
  const upiIntentUrl = generateUpiIntentUrl({
    upiId,
    payeeName,
    amount,
    note: `Fee Seat #${candidate.seat_number} - ${library.name}`,
    transactionRef: `REC_${candidate.receipt_no}`,
  });

  // 2. Generate scannable QR Code image URL
  const upiQrCodeUrl = generateUpiQrCodeUrl(
    {
      upiId,
      payeeName,
      amount,
      note: `Fee Seat #${candidate.seat_number} - ${library.name}`,
    },
    300
  );

  // 3. Generate pre-composed WhatsApp message with direct payment details
  const whatsappMessage = generateDueFeeWhatsAppMessage({
    studentName: candidate.student_name,
    studentPhone: cleanPhone,
    seatNumber: candidate.seat_label || candidate.seat_number,
    shiftName: shiftLabel,
    daysOverdue: candidate.days_overdue,
    expiryDate: candidate.end_date,
    amountDue: amount,
    libraryName: library.name,
    upiId: upiId,
    upiName: payeeName,
    digitalPassUrl: receiptAbsoluteUrl(candidate.receipt_no),
  });

  const whatsappUrl = cleanPhone
    ? `https://wa.me/91${cleanPhone}?text=${encodeURIComponent(whatsappMessage)}`
    : "";

  const handleDownloadQr = () => {
    const a = document.createElement("a");
    a.href = upiQrCodeUrl;
    a.download = `Seat_${candidate.seat_number}_${candidate.student_name.replace(/\s+/g, "_")}_QR.png`;
    a.target = "_blank";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const createQrPngBlob = async (): Promise<Blob> => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("Failed to load QR image"));
      img.src = upiQrCodeUrl;
    });

    const canvas = document.createElement("canvas");
    canvas.width = img.naturalWidth || 300;
    canvas.height = img.naturalHeight || 300;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Could not get canvas context");
    ctx.drawImage(img, 0, 0);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/png")
    );
    if (!blob) throw new Error("Could not create image blob");
    return blob;
  };

  const handleCopyQrImage = async () => {
    try {
      setCopyingQr(true);
      const blob = await createQrPngBlob();

      if (navigator.clipboard && window.ClipboardItem) {
        await navigator.clipboard.write([
          new ClipboardItem({ "image/png": blob }),
        ]);
        setCopiedQr(true);
        setTimeout(() => setCopiedQr(false), 3000);
      } else {
        handleDownloadQr();
      }
    } catch (err) {
      console.warn("Clipboard write failed, downloading QR instead:", err);
      handleDownloadQr();
    } finally {
      setCopyingQr(false);
    }
  };

  const handleShareQrWithMessage = async () => {
    try {
      setSharingQr(true);
      const blob = await createQrPngBlob();
      const fileName = `Seat_${candidate.seat_number}_${candidate.student_name.replace(/\s+/g, "_")}_UPI_QR.png`;
      const qrFile = new File([blob], fileName, { type: "image/png" });

      if (
        typeof navigator !== "undefined" &&
        typeof navigator.share === "function" &&
        (!navigator.canShare || navigator.canShare({ files: [qrFile] }))
      ) {
        await navigator.share({
          title: `Seat #${candidate.seat_number} Fee Payment QR`,
          text: whatsappMessage,
          files: [qrFile],
        });
        return;
      }

      // Fallback on desktop browsers where Web Share files aren't supported
      await handleCopyAndOpenWhatsApp();
    } catch (err: any) {
      if (err?.name === "AbortError") return;
      await handleCopyAndOpenWhatsApp();
    } finally {
      setSharingQr(false);
    }
  };

  const handleCopyAndOpenWhatsApp = async () => {
    await handleCopyQrImage();
    if (whatsappUrl) {
      window.open(whatsappUrl, "_blank");
    }
  };

  const handleCopyMessage = () => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(whatsappMessage);
      setCopiedMsg(true);
      setTimeout(() => setCopiedMsg(false), 2500);
    }
  };

  const handleCopyUpiLink = () => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(upiIntentUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-black/75 backdrop-blur-xs p-3 sm:p-4 md:p-6 flex items-start sm:items-center justify-center animate-in fade-in"
      onClick={onClose}
    >
      <div
        className="my-auto bg-card-bg border border-panel-border rounded-3xl max-w-md w-full min-w-0 shadow-2xl relative overflow-hidden animate-in zoom-in-95 flex flex-col max-h-[calc(100vh-2rem)] sm:max-h-[88vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header: shrink-0 pinned at top */}
        <div className="p-4 sm:p-5 border-b border-panel-border bg-card-bg shrink-0 flex items-center justify-between gap-3">
          <div className="space-y-0.5 text-left min-w-0">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-black bg-blue-500/15 text-blue-600 dark:text-blue-400 border border-blue-500/30">
              <span>⚡</span> Dynamic UPI QR &amp; WhatsApp
            </div>
            <h2 className="text-lg font-black text-text-main tracking-tight pt-1 truncate">
              Seat #{candidate.seat_number} &bull; {candidate.student_name}
            </h2>
            <p className="text-[11px] text-text-muted truncate">
              {shiftLabel} &bull; {candidate.days_overdue} days overdue
            </p>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-neutral-500/10 hover:bg-neutral-500/20 text-text-muted hover:text-text-main flex items-center justify-center text-sm font-bold cursor-pointer transition shrink-0"
            title="Close popup (Esc)"
          >
            ✕
          </button>
        </div>

        {/* Scrollable Modal Body */}
        <div className="p-4 sm:p-6 overflow-y-auto overflow-x-hidden flex-1 min-w-0 space-y-4 text-center overscroll-contain">
          {/* Dynamic Pre-filled QR Code Card */}
          <div className="p-4 rounded-2xl bg-white border border-neutral-200 w-full max-w-[280px] shadow-inner mx-auto">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={upiQrCodeUrl}
              alt="Dynamic UPI QR Code"
              width={200}
              height={200}
              className="rounded-lg mx-auto max-w-full h-auto"
            />
            <div className="text-[11px] font-mono font-bold text-neutral-800 mt-2">
              Scan to pay pre-filled <span className="text-emerald-600 font-black">₹{amount}</span>
            </div>
            <div className="text-[9px] text-neutral-500 font-mono break-all">
              {upiId}
            </div>

            {/* QR Quick Action Buttons */}
            <div className="flex flex-wrap items-center justify-center gap-2 mt-3 pt-2.5 border-t border-neutral-200">
              <button
                type="button"
                onClick={handleCopyQrImage}
                disabled={copyingQr}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer ${
                  copiedQr
                    ? "bg-emerald-600 text-white"
                    : "bg-neutral-100 hover:bg-neutral-200 text-neutral-800 border border-neutral-300"
                }`}
                title="Copies QR image to clipboard for easy Ctrl+V pasting into WhatsApp"
              >
                <span>{copiedQr ? "✓" : "📋"}</span>
                {copiedQr ? "QR Image Copied!" : copyingQr ? "Copying..." : "Copy QR Image"}
              </button>

              <button
                type="button"
                onClick={handleDownloadQr}
                className="px-3 py-1.5 rounded-lg text-xs font-bold bg-neutral-100 hover:bg-neutral-200 text-neutral-800 border border-neutral-300 transition flex items-center gap-1.5 shadow-xs cursor-pointer"
                title="Download QR code image to your device"
              >
                <span>⬇️</span> Save QR
              </button>
            </div>
          </div>

          {/* Amount & UPI Details */}
          <div className="p-3.5 rounded-2xl bg-neutral-500/5 border border-panel-border text-left space-y-2 text-xs min-w-0">
            <div className="flex items-center justify-between gap-2">
              <span className="text-text-muted font-medium shrink-0">Payee Name:</span>
              <span className="font-bold text-text-main truncate text-right">{payeeName}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-text-muted font-medium shrink-0">UPI ID:</span>
              <code className="font-mono font-bold text-rose-600 dark:text-rose-400 break-all text-right">{upiId}</code>
            </div>
            <div className="flex items-center justify-between pt-1 border-t border-panel-border">
              <span className="text-text-muted font-bold">Exact Amount Pre-filled:</span>
              <span className="font-black text-base text-emerald-600 dark:text-emerald-400">₹{amount}</span>
            </div>
          </div>

          {/* Message Preview Box */}
          <div className="p-3.5 rounded-2xl bg-neutral-500/5 border border-panel-border text-left space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-text-muted uppercase tracking-wider">
                WhatsApp Message Preview:
              </span>
              <button
                type="button"
                onClick={handleCopyMessage}
                className="text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer flex items-center gap-1"
              >
                <span>{copiedMsg ? "✓" : "📋"}</span>
                {copiedMsg ? "Copied" : "Copy Text"}
              </button>
            </div>
            <div className="text-[11px] font-sans text-text-main bg-card-bg p-2.5 rounded-xl border border-panel-border whitespace-pre-wrap break-words [overflow-wrap:anywhere] max-h-48 overflow-y-auto leading-relaxed select-all">
              {whatsappMessage}
            </div>
          </div>

          {/* Actions Grid */}
          <div className="space-y-2 pt-1">
            {/* Primary Actions: 1-Tap Share QR + Message (Mobile) & Copy QR + Open WhatsApp (Desktop) */}
            {cleanPhone ? (
              <div className="space-y-2">
                {typeof navigator !== "undefined" && typeof navigator.share === "function" && (
                  <button
                    type="button"
                    disabled={sharingQr}
                    onClick={handleShareQrWithMessage}
                    className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs shadow-md shadow-emerald-600/20 transition active:scale-95 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                    title="Attaches QR image + fee message together via your phone's Share menu (WhatsApp)"
                  >
                    <span>📲</span> {sharingQr ? "Preparing QR..." : "Share QR Image + Message (Mobile)"}
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleCopyAndOpenWhatsApp}
                  className="w-full py-3 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white font-extrabold text-xs shadow-md shadow-emerald-700/20 transition active:scale-95 flex items-center justify-center gap-2 cursor-pointer"
                  title="Copies QR image to clipboard and opens WhatsApp chat"
                >
                  <span>💬</span> Copy QR &amp; Open WhatsApp (Desktop)
                </button>
                <p className="text-[10px] text-text-muted">
                  On PC: press <kbd className="px-1 py-0.5 rounded bg-neutral-500/10 font-mono text-[9px] font-bold">Ctrl+V</kbd> in WhatsApp to paste the QR image with your message. On Phone: tap <strong>Share QR Image + Message</strong> and pick WhatsApp.
                </p>
              </div>
            ) : (
              <div className="text-xs text-text-muted italic py-1">
                No phone number registered for this candidate.
              </div>
            )}

            {/* Direct Mobile UPI Intent Button */}
            <div className="grid grid-cols-2 gap-2 pt-1">
              <a
                href={upiIntentUrl}
                className="py-2.5 px-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs shadow-sm transition active:scale-95 flex items-center justify-center gap-1 cursor-pointer"
                title="Opens PhonePe / GPay / Paytm directly on mobile"
              >
                <span>⚡</span> Open UPI App
              </a>

              <button
                type="button"
                onClick={handleCopyUpiLink}
                className="py-2.5 px-3 rounded-xl bg-card-bg border border-panel-border hover:bg-neutral-100 dark:hover:bg-neutral-800 text-text-main font-bold text-xs shadow-sm transition active:scale-95 flex items-center justify-center gap-1 cursor-pointer"
              >
                <span>{copied ? "✓" : "📋"}</span>
                {copied ? "Link Copied!" : "Copy UPI Link"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
