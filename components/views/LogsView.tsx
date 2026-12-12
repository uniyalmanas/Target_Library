"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { getStoredSession } from "@/lib/auth";
import { downloadCsv } from "@/lib/exportCsv";

interface HealthReport {
  checkedAt: string;
  totalMembers: number;
  totalReceipts: number;
  activeReceiptsToday: number;
  duplicatePhoneNames: { phone: string; name: string; studentIds: number[] }[];
  sharedFamilyPhones: { phone: string; members: { student_id: number; name: string }[] }[];
  missingPhones: { student_id: number; name: string; isActive: boolean }[];
  orphanReceiptsCount: number;
  fullDaySeatConflicts: { seat_id: number; receiptNos: number[] }[];
}

interface AuditLogRow {
  id: number;
  actor_role: string;
  action: string;
  entity_type: string;
  entity_id: string | null;
  summary: string;
  before_data: Record<string, unknown> | null;
  after_data: Record<string, unknown> | null;
  created_at: string;
}

export default function LogsView({ tenantSlug }: { tenantSlug: string }) {
  const [logs, setLogs] = useState<AuditLogRow[]>([]);
  const [tableMissing, setTableMissing] = useState(false);
  const [loadingLogs, setLoadingLogs] = useState(true);
  const [actionFilter, setActionFilter] = useState("ALL");
  const [searchQ, setSearchQ] = useState("");
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const [health, setHealth] = useState<HealthReport | null>(null);
  const [loadingHealth, setLoadingHealth] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const getOwnerHeaders = () => {
    const session = getStoredSession();
    const headers: Record<string, string> = {};
    if (session?.token) headers["Authorization"] = `Bearer ${session.token}`;
    if (
      typeof window !== "undefined" &&
      (localStorage.getItem("target_lib_owner_auth") === "true" ||
        sessionStorage.getItem("target_lib_owner_auth") === "true" ||
        session?.role === "owner" ||
        session?.isMaster)
    ) {
      headers["x-owner-auth"] = "TargetOwner2026";
    }
    return headers;
  };

  const fetchLogs = useCallback(async () => {
    setLoadingLogs(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        slug: tenantSlug,
        mode: "logs",
        action: actionFilter,
      });
      if (searchQ.trim()) params.set("q", searchQ.trim());

      const res = await fetch(`/api/logs?${params.toString()}`, {
        headers: getOwnerHeaders(),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Owner authorization required.");
        return;
      }
      setLogs(json.logs || []);
      setTableMissing(Boolean(json.tableMissing));
    } catch (err: any) {
      setError(err?.message || "Failed to load audit logs.");
    } finally {
      setLoadingLogs(false);
    }
  }, [tenantSlug, actionFilter, searchQ]);

  const runHealthCheck = useCallback(async () => {
    setLoadingHealth(true);
    setError(null);
    try {
      const res = await fetch(`/api/logs?slug=${encodeURIComponent(tenantSlug)}&mode=health`, {
        headers: getOwnerHeaders(),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Owner authorization required.");
        return;
      }
      setHealth(json);
    } catch (err: any) {
      setError(err?.message || "Failed to run health check.");
    } finally {
      setLoadingHealth(false);
    }
  }, [tenantSlug]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  useEffect(() => {
    runHealthCheck();
  }, [runHealthCheck]);

  const handleExportLogs = () => {
    downloadCsv({
      filename: `${tenantSlug}-audit-logs`,
      headers: ["Timestamp (IST)", "Actor", "Action", "Entity", "Entity ID", "Summary"],
      rows: logs.map((l) => [
        new Date(l.created_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }),
        l.actor_role,
        l.action,
        l.entity_type,
        l.entity_id || "",
        l.summary,
      ]),
    });
  };

  return (
    <div className="max-w-6xl mx-auto px-4 py-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3 pb-3 border-b border-panel-border">
        <div>
          <h1 className="text-xl sm:text-2xl font-black tracking-tight text-foreground flex items-center gap-2">
            <span>🛡️</span> Owner Audit Logs &amp; Database Health
          </h1>
          <p className="text-xs text-text-muted mt-0.5">
            Verify database integrity, check duplicates/family phones, and inspect every change made by staff or owners.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href={`/l/${encodeURIComponent(tenantSlug)}`}
            className="px-3 py-1.5 rounded-xl border border-panel-border bg-card-bg hover:bg-neutral-500/10 text-xs font-bold transition"
          >
            ← Desk Portal
          </Link>
          <button
            type="button"
            onClick={runHealthCheck}
            disabled={loadingHealth}
            className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold cursor-pointer transition"
          >
            {loadingHealth ? "Checking..." : "🔄 Run Health Check"}
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-semibold">
          {error}
        </div>
      )}

      {/* Database Health Panel */}
      {health && (
        <div className="bg-panel-bg border border-panel-border rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h2 className="text-sm font-extrabold uppercase tracking-wider text-foreground">
              Live Database Health Snapshot
            </h2>
            <span className="text-[11px] text-text-muted">
              Checked {new Date(health.checkedAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className="p-3 rounded-xl bg-card-bg border border-panel-border">
              <div className="text-[10px] font-bold uppercase text-text-muted">Total Members</div>
              <div className="text-xl font-black text-foreground mt-0.5">{health.totalMembers}</div>
            </div>
            <div className="p-3 rounded-xl bg-card-bg border border-panel-border">
              <div className="text-[10px] font-bold uppercase text-text-muted">Total Receipts</div>
              <div className="text-xl font-black text-foreground mt-0.5">{health.totalReceipts}</div>
            </div>
            <div className="p-3 rounded-xl bg-card-bg border border-panel-border">
              <div className="text-[10px] font-bold uppercase text-text-muted">Active Today</div>
              <div className="text-xl font-black text-emerald-600 dark:text-emerald-400 mt-0.5">{health.activeReceiptsToday}</div>
            </div>
            <div className={`p-3 rounded-xl border ${health.duplicatePhoneNames.length === 0 ? "bg-emerald-500/10 border-emerald-500/30" : "bg-rose-500/10 border-rose-500/30"}`}>
              <div className="text-[10px] font-bold uppercase text-text-muted">Duplicate IDs</div>
              <div className={`text-xl font-black mt-0.5 ${health.duplicatePhoneNames.length === 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"}`}>
                {health.duplicatePhoneNames.length}
              </div>
            </div>
            <div className={`p-3 rounded-xl border ${health.fullDaySeatConflicts.length === 0 ? "bg-emerald-500/10 border-emerald-500/30" : "bg-rose-500/10 border-rose-500/30"}`}>
              <div className="text-[10px] font-bold uppercase text-text-muted">Seat Clashes</div>
              <div className={`text-xl font-black mt-0.5 ${health.fullDaySeatConflicts.length === 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"}`}>
                {health.fullDaySeatConflicts.length}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-card-bg border border-panel-border">
              <div className="text-[10px] font-bold uppercase text-text-muted">Missing Phones</div>
              <div className="text-xl font-black text-amber-600 dark:text-amber-400 mt-0.5">{health.missingPhones.length}</div>
            </div>
          </div>

          {/* Expandable Details */}
          {(health.duplicatePhoneNames.length > 0 ||
            health.sharedFamilyPhones.length > 0 ||
            health.missingPhones.length > 0 ||
            health.fullDaySeatConflicts.length > 0) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 text-xs">
              {health.sharedFamilyPhones.length > 0 && (
                <div className="p-3 rounded-xl bg-card-bg border border-panel-border space-y-1.5">
                  <div className="font-bold text-foreground">
                    👨‍👩‍👧‍👦 Shared Family Phones ({health.sharedFamilyPhones.length})
                  </div>
                  <div className="max-h-36 overflow-y-auto space-y-1 text-[11px] text-text-muted">
                    {health.sharedFamilyPhones.map((g) => (
                      <div key={g.phone}>
                        <span className="font-mono text-foreground">{g.phone}</span>:{" "}
                        {g.members.map((m) => `#${m.student_id} ${m.name}`).join(", ")}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {health.missingPhones.length > 0 && (
                <div className="p-3 rounded-xl bg-card-bg border border-panel-border space-y-1.5">
                  <div className="font-bold text-foreground">
                    📵 Students Without Phone ({health.missingPhones.length})
                  </div>
                  <div className="max-h-36 overflow-y-auto space-y-1 text-[11px] text-text-muted">
                    {health.missingPhones.map((m) => (
                      <div key={m.student_id} className="flex items-center justify-between">
                        <Link
                          href={`/l/${encodeURIComponent(tenantSlug)}/members/${m.student_id}`}
                          className="hover:underline text-foreground font-medium"
                        >
                          #{m.student_id} {m.name}
                        </Link>
                        {m.isActive && (
                          <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                            Active
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Audit Logs Section */}
      <div className="bg-panel-bg border border-panel-border rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <h2 className="text-sm font-extrabold uppercase tracking-wider text-foreground">
            Immutable Activity Audit Log
          </h2>
          <div className="flex items-center gap-2 flex-wrap">
            <input
              type="text"
              placeholder="Search ID, receipt #, or name..."
              value={searchQ}
              onChange={(e) => setSearchQ(e.target.value)}
              className="px-3 py-1.5 rounded-xl bg-input-bg border border-input-border text-xs text-foreground outline-none focus:border-rose-500 w-52"
            />
            <select
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
              className="px-3 py-1.5 rounded-xl bg-input-bg border border-input-border text-xs text-foreground outline-none focus:border-rose-500"
            >
              <option value="ALL">All Actions</option>
              <option value="MEMBER_ID_CHANGED">Member ID Changed</option>
              <option value="RECEIPT_CREATED">Receipt Created</option>
              <option value="RECEIPT_EDITED">Receipt Edited</option>
              <option value="RECEIPT_VACATED">Seat Vacated</option>
              <option value="RECEIPT_DELETED">Receipt Deleted</option>
              <option value="ADMISSION_APPROVED">QR Admission Approved</option>
              <option value="ADMISSION_REJECTED">QR Admission Rejected</option>
            </select>
            <button
              type="button"
              onClick={handleExportLogs}
              disabled={logs.length === 0}
              className="px-3 py-1.5 rounded-xl border border-panel-border bg-card-bg hover:bg-neutral-500/10 disabled:opacity-50 text-xs font-bold cursor-pointer transition"
            >
              ⬇ Export CSV
            </button>
          </div>
        </div>

        {tableMissing && (
          <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300 text-xs">
            <strong>Setup note:</strong> Run <code className="font-mono">supabase/CREATE_AUDIT_LOGS.sql</code> in the Supabase SQL Editor to start recording live activity logs.
          </div>
        )}

        {loadingLogs ? (
          <p className="text-xs text-text-muted py-6 text-center">Loading audit logs...</p>
        ) : logs.length === 0 ? (
          <p className="text-xs text-text-muted py-6 text-center">
            No audit log entries recorded yet. New receipts, edits, ID changes, and vacates will appear here automatically.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-panel-border text-[10px] uppercase tracking-wider text-text-muted">
                  <th className="py-2 pr-3">Time (IST)</th>
                  <th className="py-2 pr-3">Actor</th>
                  <th className="py-2 pr-3">Action</th>
                  <th className="py-2 pr-3">Summary</th>
                  <th className="py-2 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-panel-border/50">
                {logs.map((l) => (
                  <tr key={l.id} className="hover:bg-neutral-500/5">
                    <td className="py-2.5 pr-3 whitespace-nowrap font-mono text-[11px] text-text-muted">
                      {new Date(l.created_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}
                    </td>
                    <td className="py-2.5 pr-3 whitespace-nowrap">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-neutral-500/10 text-foreground uppercase">
                        {l.actor_role}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 whitespace-nowrap font-mono text-[11px] font-bold text-rose-600 dark:text-rose-400">
                      {l.action}
                    </td>
                    <td className="py-2.5 pr-3 text-foreground">
                      {l.summary}
                      {expandedId === l.id && (l.before_data || l.after_data) && (
                        <div className="mt-2 p-2.5 rounded-lg bg-input-bg border border-panel-border font-mono text-[10px] space-y-1">
                          {l.before_data && (
                            <div>
                              <span className="text-rose-500 font-bold">BEFORE:</span>{" "}
                              {JSON.stringify(l.before_data)}
                            </div>
                          )}
                          {l.after_data && (
                            <div>
                              <span className="text-emerald-500 font-bold">AFTER:</span>{" "}
                              {JSON.stringify(l.after_data)}
                            </div>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 text-right whitespace-nowrap">
                      {(l.before_data || l.after_data) && (
                        <button
                          type="button"
                          onClick={() => setExpandedId(expandedId === l.id ? null : l.id)}
                          className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                        >
                          {expandedId === l.id ? "Hide" : "Before/After"}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
