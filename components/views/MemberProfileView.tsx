"use client";

import { computeEndDate, getTodayIST } from "@/lib/dates";

import { useEffect, useState, Suspense } from "react";
import { useParams, useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import { getShiftDisplayLabel, sortShiftsChronologically } from "@/lib/shifts";
import { DEFAULT_SHIFTS } from "@/lib/tenant";
import VacateConfirmModal from "@/lib/VacateConfirmModal";
import StudentIdCardModal from "@/components/StudentIdCardModal";
import { computeFeeVariance } from "@/lib/feeVariance";
import { getStoredSession } from "@/lib/auth";
import { receiptAbsoluteUrl } from "@/lib/publicReceiptUrl";

export function MemberProfileContent({
  tenantSlug,
  memberId,
}: {
  tenantSlug?: string;
  memberId?: string;
}) {
  const params = useParams();
  const searchParams = useSearchParams();
  const router = useRouter();
  const id = memberId || (params?.id as string);
  const slugFromQuery = searchParams.get("slug");

  const [data, setData] = useState<{ member: any; receipts: any[]; library?: any; settings?: any } | null>(null);
  const [vacating, setVacating] = useState(false);
  const [showVacateModal, setShowVacateModal] = useState(false);
  const [showIdCardModal, setShowIdCardModal] = useState(false);
  const [editingId, setEditingId] = useState(false);
  const [newIdInput, setNewIdInput] = useState("");
  const [savingId, setSavingId] = useState(false);
  const [idError, setIdError] = useState<string | null>(null);
  const [idConflict, setIdConflict] = useState<{ student_id: number; name: string } | null>(null);
  const [idAvailable, setIdAvailable] = useState(false);
  const [claimModal, setClaimModal] = useState<{
    claimUrl: string;
    whatsappUrl: string | null;
    phone: string | null;
  } | null>(null);
  const [claimLoading, setClaimLoading] = useState(false);
  const [claimCopied, setClaimCopied] = useState(false);
  const [claimErr, setClaimErr] = useState<string | null>(null);

  const handleGenerateClaimLink = async () => {
    if (!data?.member) return;
    setClaimLoading(true);
    setClaimErr(null);
    setClaimCopied(false);
    try {
      const s = getStoredSession();
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (s?.token) headers["Authorization"] = `Bearer ${s.token}`;
      const activeSlug = tenantSlug || slugFromQuery || data?.library?.slug || s?.librarySlug || "target-library";
      const res = await fetch(`/api/libraries/${encodeURIComponent(activeSlug)}/student/claim-link`, {
        method: "POST",
        headers,
        body: JSON.stringify({ student_id: data.member.student_id }),
      });
      const json = (await res.json()) as {
        error?: string;
        claimUrl?: string;
        whatsappUrl?: string | null;
        phone?: string | null;
      };
      if (!res.ok || !json.claimUrl) {
        setClaimErr(json.error || "Could not create activation link.");
        return;
      }
      setClaimModal({
        claimUrl: json.claimUrl,
        whatsappUrl: json.whatsappUrl ?? null,
        phone: json.phone ?? null,
      });
    } catch {
      setClaimErr("Network error while creating activation link.");
    } finally {
      setClaimLoading(false);
    }
  };

  useEffect(() => {
    if (!editingId || !data?.member) {
      setIdConflict(null);
      setIdAvailable(false);
      return;
    }
    const trimmed = newIdInput.trim();
    const parsed = Number(trimmed);
    if (!trimmed || !Number.isInteger(parsed) || parsed <= 0 || parsed === data.member.student_id) {
      setIdConflict(null);
      setIdAvailable(false);
      return;
    }
    const timer = setTimeout(() => {
      const s = getStoredSession();
      const headers: Record<string, string> = {};
      if (s?.token) headers["Authorization"] = `Bearer ${s.token}`;
      const activeSlug = tenantSlug || slugFromQuery || data?.library?.slug || s?.librarySlug || "target-library";
      fetch(`/api/members/${parsed}?slug=${encodeURIComponent(activeSlug)}`, { headers })
        .then(async (r) => {
          if (r.ok) {
            const d = await r.json();
            if (d?.member) {
              setIdConflict({ student_id: parsed, name: d.member.name });
              setIdAvailable(false);
              return;
            }
          }
          if (r.status === 404) {
            setIdConflict(null);
            setIdAvailable(true);
          }
        })
        .catch(() => {});
    }, 250);
    return () => clearTimeout(timer);
  }, [newIdInput, editingId, data?.member]);

  useEffect(() => {
    if (id) {
      const s = getStoredSession();
      const activeSlug = tenantSlug || slugFromQuery || s?.librarySlug;
      const url = activeSlug ? `/api/members/${id}?slug=${encodeURIComponent(activeSlug)}` : `/api/members/${id}`;
      fetch(url)
        .then((r) => r.json())
        .then(setData);
    }
  }, [id, tenantSlug, slugFromQuery]);

  if (!data) return <p className="text-neutral-400 text-center py-10">Loading member profile...</p>;
  if (!data.member) return <p className="text-rose-400 text-center py-10">Member not found.</p>;

  const { member, receipts, library, settings } = data;
  const slug = tenantSlug || slugFromQuery || library?.slug || "target-library";
  const libraryDisplayName = library?.name || (library?.slug ? library.slug.replace(/-/g, " ").toUpperCase() : "Library Workspace");

  const shiftsConfig = settings?.shifts_config
    ? sortShiftsChronologically(settings.shifts_config)
    : DEFAULT_SHIFTS;

  const today = getTodayIST();
  const activeReceipt = receipts.find((r) => r.end_date >= today && !r.is_vacated && !r.is_cancelled);

  const session = typeof window !== "undefined" ? getStoredSession() : null;
  const isOwner =
    session?.role === "owner" ||
    session?.isMaster ||
    (typeof window !== "undefined" &&
      (localStorage.getItem("target_lib_owner_auth") === "true" ||
        sessionStorage.getItem("target_lib_owner_auth") === "true"));

  const handleSaveStudentId = async () => {
    const parsed = Number(newIdInput.trim());
    if (!Number.isInteger(parsed) || parsed <= 0) {
      setIdError("Enter a valid positive whole number.");
      return;
    }
    if (parsed === member.student_id) {
      setEditingId(false);
      setIdError(null);
      return;
    }
    setSavingId(true);
    setIdError(null);
    try {
      const reqHeaders: Record<string, string> = { "Content-Type": "application/json" };
      if (session?.token) reqHeaders["Authorization"] = `Bearer ${session.token}`;

      const res = await fetch(`/api/members/${member.student_id}`, {
        method: "PATCH",
        headers: reqHeaders,
        body: JSON.stringify({ new_student_id: parsed, slug }),
      });
      const json = await res.json();
      if (!res.ok) {
        setIdError(json.error || "Failed to update Student ID.");
        return;
      }
      setEditingId(false);
      if (tenantSlug) {
        router.replace(`/l/${encodeURIComponent(slug)}/members/${parsed}`);
      } else {
        router.replace(`/members/${parsed}`);
      }
    } catch (err: any) {
      setIdError(err?.message || "Failed to update Student ID.");
    } finally {
      setSavingId(false);
    }
  };

  const shiftLabel = (shift: string | null, subType?: string | null) =>
    getShiftDisplayLabel(shift, subType, shiftsConfig);

  const phone = member.phone;
  let activeWaUrl = "";
  if (activeReceipt && phone) {
    const text = `${libraryDisplayName}\nReceipt No: ${activeReceipt.receipt_no}\nName: ${member.name}\nSeat No: ${activeReceipt.seats?.seat_number}\nType: ${shiftLabel(activeReceipt.shift_type, activeReceipt.subscription_type)}\nAmount Paid: Rs ${activeReceipt.amount_paid}\nValid till: ${activeReceipt.end_date}\nDigital Pass & Invoice: ${receiptAbsoluteUrl(activeReceipt.receipt_no)}`;
    const digits = phone.replace(/\D/g, "");
    const withCountryCode = digits.length === 10 ? `91${digits}` : digits;
    activeWaUrl = `https://wa.me/${withCountryCode}?text=${encodeURIComponent(text)}`;
  }

  const getRenewUrl = () => {
    if (receipts.length === 0) {
      return `/l/${encodeURIComponent(slug)}/new-receipt?student_id=${member.student_id}`;
    }
    const mostRecent = receipts[0];
    const isExpired = mostRecent.end_date < today;
    let nextStart = today;
    if (!isExpired) {
      nextStart = computeEndDate(mostRecent.end_date, 1);
    }

    const searchObj = new URLSearchParams({
      student_id: member.student_id.toString(),
      seat_number: mostRecent.seats?.seat_number?.toString() || "",
      subscription_type: mostRecent.subscription_type,
      shift_type: mostRecent.shift_type || "",
      has_sheet: mostRecent.has_sheet.toString(),
      amount: mostRecent.amount_paid.toString(),
      start_date: nextStart,
    });
    return `/l/${encodeURIComponent(slug)}/new-receipt?${searchObj.toString()}`;
  };

  const handleVacate = async (receipt_no: number) => {
    setVacating(true);
    try {
      const res = await fetch("/api/receipts", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ receipt_no, slug }),
      });
      if (res.ok) {
        // Refetch member details
        const r = await fetch(`/api/members/${id}?slug=${encodeURIComponent(slug)}`);
        const updated = await r.json();
        setData(updated);
      } else {
        const error = await res.json();
        alert(`Error vacating seat: ${error.error || "Unknown error"}`);
      }
    } catch (err: any) {
      alert(`Error vacating seat: ${err.message || "Unknown error"}`);
    } finally {
      setVacating(false);
      setShowVacateModal(false);
    }
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto px-4 py-6">
      {/* Top Breadcrumbs */}
      <div className="flex items-center justify-between pb-3 border-b border-panel-border flex-wrap gap-2">
        <div className="flex items-center gap-3">
          <Link
            href={`/l/${encodeURIComponent(slug)}`}
            className="px-2.5 py-1 rounded-xl border border-panel-border bg-card-bg hover:bg-neutral-500/10 text-xs font-bold transition flex items-center gap-1"
          >
            ← Desk Portal
          </Link>
          <Link
            href={`/l/${encodeURIComponent(slug)}/members`}
            className="text-xs font-semibold text-rose-600 dark:text-rose-500 hover:underline transition-all flex items-center gap-1.5"
          >
            <span>&larr;</span> Back to Member Directory
          </Link>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={handleGenerateClaimLink}
            disabled={claimLoading}
            className="text-xs font-bold px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white shadow-xs transition cursor-pointer disabled:opacity-60"
          >
            {claimLoading ? "Creating Link..." : "WhatsApp Login Link"}
          </button>
          <button
            type="button"
            onClick={() => setShowIdCardModal(true)}
            className="text-xs font-bold px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white shadow-xs transition cursor-pointer"
          >
            🪪 Print ID Card
          </button>
          {slug !== "target-library" && (
            <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
              Workspace: {slug}
            </span>
          )}
        </div>
      </div>

      {claimErr && (
        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-semibold">
          {claimErr}
        </div>
      )}

      {claimModal && (
        <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-2xl p-4 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-black text-foreground">
                Student Activation Link Ready
              </h3>
              <p className="text-xs text-text-muted mt-0.5">
                Send this private 1-time link to <strong className="text-foreground">{member.name}</strong>{claimModal.phone ? ` (+91 ${claimModal.phone})` : ""} so they can set their PIN and link their Gmail safely. Expires in 7 days.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setClaimModal(null)}
              className="text-xs text-text-muted hover:text-foreground font-bold cursor-pointer"
            >
              ✕
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {claimModal.whatsappUrl && (
              <a
                href={claimModal.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition"
              >
                Send on WhatsApp ↗
              </a>
            )}
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(claimModal.claimUrl);
                setClaimCopied(true);
              }}
              className="px-4 py-2 rounded-xl bg-card-bg border border-panel-border hover:border-foreground/25 text-xs font-bold text-foreground cursor-pointer"
            >
              {claimCopied ? "Copied!" : "Copy Private Link"}
            </button>
          </div>
        </div>
      )}

      {/* Profile Header Card */}
      <div className="bg-panel-bg border border-panel-border rounded-2xl p-6 backdrop-blur-md shadow-xl flex justify-between items-center flex-wrap gap-4 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-24 h-24 bg-gradient-to-bl from-rose-500/[calc(var(--glow-opacity)*0.5)] to-transparent pointer-events-none" />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-2xl font-extrabold tracking-tight text-foreground truncate">{member.name}</h1>
            <span
              className={`inline-flex items-center gap-1 text-[8px] font-extrabold uppercase px-2 py-0.5 rounded-full border ${
                activeReceipt
                  ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
                  : "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20"
              }`}
            >
              <span
                className={`w-1 h-1 rounded-full ${
                  activeReceipt ? "bg-emerald-500 animate-pulse" : "bg-rose-500"
                }`}
              />
              {activeReceipt ? `Active (Seat ${activeReceipt.seats?.seat_number})` : "Not Enrolled"}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-muted mt-2">
            <span className="flex items-center gap-1.5">
              Member ID: <span className="font-mono text-foreground font-semibold">#{member.student_id}</span>
              {isOwner && !editingId && (
                <button
                  type="button"
                  onClick={() => {
                    setNewIdInput(String(member.student_id));
                    setIdError(null);
                    setEditingId(true);
                  }}
                  className="text-[10px] font-bold px-1.5 py-0.5 rounded border border-panel-border hover:border-rose-500/50 text-rose-600 dark:text-rose-400 cursor-pointer transition"
                >
                  Edit ID
                </button>
              )}
            </span>
            <span>&bull;</span>
            <span>Joined: <span className="text-text-details font-medium">{member.date_of_joining}</span></span>
            {member.phone && (
              <>
                <span>&bull;</span>
                <span>Phone: <span className="text-text-details font-medium">{member.phone}</span></span>
              </>
            )}
            {member.aadhar_no && (
              <>
                <span>&bull;</span>
                <span>Aadhaar: <span className="text-text-details font-mono">{member.aadhar_no}</span></span>
              </>
            )}
            {member.aadhar_image && (
              <>
                <span>&bull;</span>
                <a
                  href={member.aadhar_image}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-rose-500 hover:underline font-semibold"
                >
                  🪪 View Aadhaar Image
                </a>
              </>
            )}
          </div>
          {isOwner && editingId && (
            <div className="mt-3 p-3 rounded-xl bg-input-bg border border-panel-border max-w-md space-y-2">
              <div className="text-[11px] font-bold text-foreground">
                Change Member ID (Owner Only — Must Match Register)
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  value={newIdInput}
                  onChange={(e) => setNewIdInput(e.target.value)}
                  placeholder="Enter register ID"
                  className={`w-36 bg-panel-bg border rounded-lg px-2.5 py-1.5 text-xs font-mono text-foreground outline-none ${
                    idConflict
                      ? "border-rose-500"
                      : idAvailable
                      ? "border-emerald-500"
                      : "border-input-border focus:border-rose-500"
                  }`}
                />
                <button
                  type="button"
                  disabled={savingId || Boolean(idConflict)}
                  onClick={handleSaveStudentId}
                  className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer transition"
                >
                  {savingId ? "Saving..." : "Save ID"}
                </button>
                <button
                  type="button"
                  disabled={savingId}
                  onClick={() => {
                    setEditingId(false);
                    setIdError(null);
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-panel-border text-xs text-text-muted hover:text-foreground cursor-pointer transition"
                >
                  Cancel
                </button>
              </div>
              {idConflict && (
                <p className="text-[11px] text-rose-500 font-semibold">
                  ⚠️ ID #{idConflict.student_id} is already assigned to {idConflict.name}. No two IDs can match.
                </p>
              )}
              {idAvailable && !idConflict && (
                <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
                  ✓ ID #{newIdInput.trim()} is available
                </p>
              )}
              {idError && <p className="text-[11px] text-rose-500 font-medium">{idError}</p>}
            </div>
          )}
        </div>

        <div className="flex gap-3">
          <Link
            href={getRenewUrl()}
            className="bg-rose-600 hover:bg-rose-500 text-white font-semibold text-xs px-4 py-2.5 rounded-lg shadow-md shadow-rose-600/10 transition-all duration-200 cursor-pointer hover:-translate-y-0.5"
          >
            {activeReceipt ? "Renew Subscription" : "Add Subscription / Assign Seat"}
          </Link>
        </div>
      </div>

      {/* Active Subscription Banner */}
      {activeReceipt ? (
        <div className="bg-emerald-500/10 border border-emerald-500/25 rounded-2xl p-5 text-sm flex justify-between items-center flex-wrap gap-4">
          <div>
            <div className="text-[10px] font-extrabold uppercase tracking-widest text-emerald-600 dark:text-emerald-400 mb-1 flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block animate-pulse" />
              Active Subscription
            </div>
            <p className="text-foreground text-base font-semibold">
              Seat {activeReceipt.seats?.seat_number} &middot; {shiftLabel(activeReceipt.shift_type, activeReceipt.subscription_type)}
              {activeReceipt.has_sheet ? " (with sheet)" : ""}
            </p>
            <p className="text-xs text-text-muted mt-1">Valid until {activeReceipt.end_date}</p>
          </div>
          <div className="flex gap-2 items-center">
            {activeWaUrl && (
              <a
                href={activeWaUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs px-4 py-2 rounded-lg font-semibold transition-all duration-200 cursor-pointer flex items-center gap-1 hover:-translate-y-0.5"
              >
                💬 Share Pass
              </a>
            )}
            <Link
              href={`/receipts/${activeReceipt.receipt_no}`}
              className="bg-panel-bg hover:bg-neutral-200 dark:hover:bg-neutral-800 text-text-details border border-panel-border text-xs px-4 py-2 rounded-lg font-semibold transition-all duration-200 cursor-pointer flex items-center gap-1"
            >
              🎟️ View Pass
            </Link>
            <button
              disabled={vacating}
              onClick={() => setShowVacateModal(true)}
              className="bg-panel-bg hover:bg-neutral-200 dark:hover:bg-neutral-800 text-text-muted hover:text-red-500 border border-card-border text-xs px-4 py-2 rounded-lg font-semibold transition-all duration-200 cursor-pointer disabled:opacity-50"
            >
              {vacating ? "Vacating..." : "Vacate Seat"}
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-panel-bg border border-panel-border border-dashed rounded-2xl p-6 text-center text-sm text-text-muted">
          ⚠️ This member currently has no active study space subscription.
        </div>
      )}

      {/* Payment History Timeline */}
      <div className="space-y-3">
        <h2 className="text-sm font-bold uppercase tracking-wider text-text-muted">Payment &amp; Billing History</h2>
        <div className="space-y-2.5">
          {receipts.map((r) => (
            <div
              key={r.receipt_no}
              className="bg-card-bg border border-card-border hover:border-rose-500/40 rounded-xl p-4 flex justify-between items-center flex-wrap gap-2 text-sm transition-all duration-200 shadow-sm"
            >
              <div>
                <p className="font-semibold text-foreground">
                  Receipt #{r.receipt_no} &bull; Seat {r.seats?.seat_number}
                </p>
                <p className="text-xs text-text-muted mt-1">
                  Type: {shiftLabel(r.shift_type, r.subscription_type)} {r.has_sheet && "(with sheet/desk space)"} &bull; Valid: {r.start_date} &rarr; {r.end_date}
                </p>
              </div>
              <div className="text-right flex flex-col items-end">
                <span className="font-mono font-extrabold text-foreground text-base">₹{r.amount_paid}</span>
                {(() => {
                  const variance = computeFeeVariance(r.amount_paid, r.expected_amount);
                  if (!variance.hasVariance && !r.fee_note) return null;
                  return (
                    <div className="flex flex-col items-end gap-0.5 mt-0.5">
                      {variance.hasVariance && (
                        <span
                          className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded ${
                            variance.type === "less"
                              ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                              : "bg-sky-500/15 text-sky-700 dark:text-sky-300"
                          }`}
                        >
                          {variance.label}
                        </span>
                      )}
                      {r.fee_note && (
                        <span className="text-[10px] text-text-muted italic max-w-[200px] truncate" title={r.fee_note}>
                          {r.fee_note}
                        </span>
                      )}
                    </div>
                  );
                })()}
                <div className="flex gap-3 items-center mt-1">
                  <Link
                    href={`/receipts/${r.receipt_no}`}
                    className="text-[10px] text-rose-600 dark:text-rose-400 font-bold hover:underline"
                  >
                    🎟️ Digital Pass
                  </Link>
                  <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold uppercase tracking-wider">Paid</span>
                </div>
              </div>
            </div>
          ))}
          {receipts.length === 0 && (
            <p className="text-xs text-text-muted text-center py-6">No previous transactions on file.</p>
          )}
        </div>
      </div>

      <StudentIdCardModal
        isOpen={showIdCardModal}
        onClose={() => setShowIdCardModal(false)}
        library={data.library ? { ...data.library, slug } : { name: "Study Library", slug }}
        member={member}
        activeReceipt={activeReceipt}
        shiftsConfig={shiftsConfig}
      />

      {/* Vacate Final Warning Confirmation Modal */}
      {activeReceipt && (
        <VacateConfirmModal
          isOpen={showVacateModal}
          onClose={() => setShowVacateModal(false)}
          isVacating={vacating}
          candidate={{
            studentName: member?.name || "Student",
            seatNumber: activeReceipt.seats?.seat_number,
            studentPhone: member?.phone,
            shiftLabel: shiftLabel(activeReceipt.shift_type, activeReceipt.subscription_type),
            amountPaid: activeReceipt.amount_paid,
            endDate: activeReceipt.end_date,
          }}
          onConfirm={() => handleVacate(activeReceipt.receipt_no)}
        />
      )}
    </div>
  );
}

export default function MemberProfileView({
  tenantSlug,
  memberId,
}: {
  tenantSlug?: string;
  memberId?: string;
}) {
  return (
    <Suspense fallback={<p className="text-neutral-400 text-center py-10">Loading member profile...</p>}>
      <MemberProfileContent tenantSlug={tenantSlug} memberId={memberId} />
    </Suspense>
  );
}
