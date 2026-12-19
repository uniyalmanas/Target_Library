"use client";

import { ShiftConfig } from "@/lib/types";
import { getShiftDisplayLabel } from "@/lib/shifts";

interface StudentIdCardModalProps {
  isOpen: boolean;
  onClose: () => void;
  library: {
    name: string;
    city?: string | null;
    slug: string;
    logo_url?: string | null;
  } | null;
  member: {
    student_id: number;
    name: string;
    phone?: string | null;
    date_of_joining?: string | null;
  };
  activeReceipt: {
    seat_id?: number;
    subscription_type: string;
    shift_type: string | null;
    start_date: string;
    end_date: string;
    seats?: { seat_number?: number } | null;
  } | null;
  shiftsConfig?: ShiftConfig[];
}

export default function StudentIdCardModal({
  isOpen,
  onClose,
  library,
  member,
  activeReceipt,
  shiftsConfig = [],
}: StudentIdCardModalProps) {
  if (!isOpen) return null;

  const libraryName = library?.name || "Study Library";
  const librarySlug = library?.slug || "target-library";
  const seatLabel =
    activeReceipt?.seats?.seat_number === 9999
      ? "Floating"
      : activeReceipt?.seats?.seat_number
      ? `#${activeReceipt.seats.seat_number}`
      : "Unassigned";

  const shiftLabel = activeReceipt
    ? getShiftDisplayLabel(
        activeReceipt.shift_type,
        activeReceipt.subscription_type,
        shiftsConfig
      )
    : "No Active Plan";

  const portalUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/l/${encodeURIComponent(librarySlug)}/student`
      : `https://www.karopadhai.com/l/${encodeURIComponent(librarySlug)}/student`;

  const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(
    portalUrl
  )}`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 print:bg-white print:p-0 print:static">
      <div className="bg-card-bg border border-panel-border rounded-3xl max-w-md w-full p-6 space-y-5 shadow-2xl print:border-0 print:shadow-none print:p-0 print:max-w-none">
        {/* Modal Header (hidden when printing) */}
        <div className="flex items-center justify-between print:hidden">
          <h2 className="text-base font-extrabold text-text-main">
            🪪 Printable Student ID Card
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="text-xs font-bold px-2.5 py-1 rounded-lg border border-panel-border text-text-muted hover:text-text-main cursor-pointer"
          >
            ✕ Close
          </button>
        </div>

        {/* Printable ID Card */}
        <div
          id="student-id-card"
          className="mx-auto w-full max-w-[340px] rounded-2xl border-2 border-rose-500/40 bg-white text-slate-900 overflow-hidden shadow-lg print:shadow-none print:border-slate-800"
        >
          {/* Card Header */}
          <div className="bg-gradient-to-r from-rose-600 to-amber-500 text-white px-4 py-3 flex items-center justify-between">
            <div className="flex items-center gap-2.5 min-w-0">
              {library?.logo_url ? (
                <img
                  src={library.logo_url}
                  alt={libraryName}
                  className="w-8 h-8 rounded-lg object-cover bg-white p-0.5 shrink-0"
                />
              ) : (
                <div className="w-8 h-8 rounded-lg bg-white/20 flex items-center justify-center font-black text-xs shrink-0">
                  {libraryName.slice(0, 2).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <div className="font-black text-xs tracking-wide truncate uppercase">
                  {libraryName}
                </div>
                <div className="text-[10px] text-white/85 truncate">
                  {library?.city || "Student Identity Pass"}
                </div>
              </div>
            </div>
            <span className="text-[10px] font-mono font-bold bg-black/25 px-2 py-0.5 rounded">
              ID #{member.student_id}
            </span>
          </div>

          {/* Card Body */}
          <div className="p-4 flex items-center justify-between gap-3">
            <div className="space-y-1.5 min-w-0 flex-1">
              <div>
                <div className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">
                  Student Name
                </div>
                <div className="font-black text-base text-slate-900 truncate">
                  {member.name}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
                <div>
                  <div className="text-[10px] text-slate-500 font-semibold">Seat</div>
                  <div className="font-extrabold text-slate-900">{seatLabel}</div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-500 font-semibold">Shift</div>
                  <div className="font-bold text-slate-800 truncate">{shiftLabel}</div>
                </div>
              </div>

              {activeReceipt ? (
                <div className="pt-1 text-[11px] text-emerald-700 font-bold">
                  Valid: {activeReceipt.start_date} → {activeReceipt.end_date}
                </div>
              ) : (
                <div className="pt-1 text-[11px] text-rose-600 font-bold">
                  Status: Inactive / Expired
                </div>
              )}

              {member.phone && (
                <div className="text-[10px] text-slate-500">
                  Ph: {member.phone}
                </div>
              )}
            </div>

            {/* Verification QR */}
            <div className="shrink-0 flex flex-col items-center gap-1">
              <img
                src={qrUrl}
                alt="Verify Student QR"
                className="w-20 h-20 rounded-lg border border-slate-200 p-1 bg-white"
              />
              <span className="text-[9px] text-slate-500 font-semibold">Scan to Verify</span>
            </div>
          </div>
        </div>

        {/* Print Button (hidden when printing) */}
        <div className="flex items-center justify-end gap-2 print:hidden">
          <button
            type="button"
            onClick={() => window.print()}
            className="w-full py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow-sm transition cursor-pointer"
          >
            🖨️ Print / Save ID Card PDF
          </button>
        </div>
      </div>
    </div>
  );
}
