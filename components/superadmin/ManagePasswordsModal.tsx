"use client";

import React from "react";
import { Library } from "@/lib/types";

interface ManagePasswordsModalProps {
  library: Library | null;
  onClose: () => void;
  onMasterLogin: (lib: Library) => void;
  passwordActionFeedback: { type: "success" | "error"; message: string } | null;
  newOwnerPassword: string;
  setNewOwnerPassword: (val: string) => void;
  updatingOwnerPass: boolean;
  newStaffPassword: string;
  setNewStaffPassword: (val: string) => void;
  updatingStaffPass: boolean;
  onUpdatePassword: (role: "owner" | "staff") => void;
}

export default function ManagePasswordsModal({
  library,
  onClose,
  onMasterLogin,
  passwordActionFeedback,
  newOwnerPassword,
  setNewOwnerPassword,
  updatingOwnerPass,
  newStaffPassword,
  setNewStaffPassword,
  updatingStaffPass,
  onUpdatePassword,
}: ManagePasswordsModalProps) {
  if (!library) return null;

  return (
    <div
      className="fixed inset-0 bg-black/75 backdrop-blur-xs flex items-start sm:items-center justify-center p-3 sm:p-4 md:p-6 z-50 overflow-y-auto animate-in fade-in"
      onClick={onClose}
    >
      <div
        className="my-auto bg-card-bg border border-panel-border rounded-3xl max-w-lg w-full shadow-2xl animate-in fade-in zoom-in duration-150 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-panel-border p-4 sm:p-5 bg-card-bg">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-600 dark:text-amber-400 flex items-center justify-center text-xl">
              🔑
            </div>
            <div>
              <h3 className="font-black text-base sm:text-lg text-text-main">
                Password &amp; Master Access
              </h3>
              <p className="text-xs text-text-muted">
                {library.name} • /l/{library.slug}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-neutral-500/10 hover:bg-neutral-500/20 text-text-muted hover:text-text-main flex items-center justify-center text-sm font-bold cursor-pointer transition shrink-0"
          >
            ✕
          </button>
        </div>

        <div className="p-4 sm:p-6 space-y-5 text-xs">
          {/* Ghost Mode Instant Entry Banner */}
          <div className="p-4 rounded-2xl bg-gradient-to-r from-amber-500/10 via-rose-500/10 to-transparent border border-amber-500/30 flex items-center justify-between gap-3">
            <div>
              <div className="font-extrabold text-sm text-text-main flex items-center gap-1.5">
                <span>👑</span> Instant Ghost Mode Login
              </div>
              <p className="text-[11px] text-text-muted mt-0.5 leading-relaxed">
                Enter this library workspace immediately as Owner with all permissions unlocked. Zero password prompts.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onMasterLogin(library)}
              className="px-3 py-2 rounded-xl bg-gradient-to-r from-amber-600 to-rose-600 hover:from-amber-500 hover:to-rose-500 text-white font-black text-xs shadow-md transition active:scale-95 whitespace-nowrap cursor-pointer"
            >
              Enter Now 🚀
            </button>
          </div>

          {/* Feedback toast inside modal */}
          {passwordActionFeedback && (
            <div
              className={`p-3 rounded-xl border text-xs font-bold flex items-center gap-2 ${
                passwordActionFeedback.type === "success"
                  ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-700 dark:text-emerald-300"
                  : "bg-rose-500/15 border-rose-500/30 text-rose-700 dark:text-rose-300"
              }`}
            >
              <span>{passwordActionFeedback.type === "success" ? "✅" : "⚠️"}</span>
              <span>{passwordActionFeedback.message}</span>
            </div>
          )}

          {/* Section 1: Reset Owner Password */}
          <div className="p-4 rounded-2xl bg-neutral-500/5 border border-panel-border space-y-3">
            <div className="flex items-center justify-between">
              <div className="font-extrabold text-xs text-text-main flex items-center gap-1.5">
                <span>👑</span> Reset Owner Password
              </div>
              <span className="text-[10px] text-text-muted font-mono">Role: owner</span>
            </div>
            <p className="text-[11px] text-text-muted">
              Overwrite the owner passcode for this library. No old password required.
            </p>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Enter new owner password..."
                value={newOwnerPassword}
                onChange={(e) => setNewOwnerPassword(e.target.value)}
                className="flex-1 bg-background border border-panel-border rounded-xl px-3 py-2 text-xs text-text-main font-mono focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
              <button
                type="button"
                disabled={updatingOwnerPass || !newOwnerPassword.trim()}
                onClick={() => onUpdatePassword("owner")}
                className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs transition cursor-pointer disabled:opacity-50"
              >
                {updatingOwnerPass ? "Saving..." : "Update"}
              </button>
            </div>
          </div>

          {/* Section 2: Reset Staff Password */}
          <div className="p-4 rounded-2xl bg-neutral-500/5 border border-panel-border space-y-3">
            <div className="flex items-center justify-between">
              <div className="font-extrabold text-xs text-text-main flex items-center gap-1.5">
                <span>💻</span> Reset Front Desk Staff Password
              </div>
              <span className="text-[10px] text-text-muted font-mono">Role: staff</span>
            </div>
            <p className="text-[11px] text-text-muted">
              Overwrite the staff password used by front-desk operators.
            </p>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Enter new staff password..."
                value={newStaffPassword}
                onChange={(e) => setNewStaffPassword(e.target.value)}
                className="flex-1 bg-background border border-panel-border rounded-xl px-3 py-2 text-xs text-text-main font-mono focus:outline-none focus:ring-2 focus:ring-rose-500"
              />
              <button
                type="button"
                disabled={updatingStaffPass || !newStaffPassword.trim()}
                onClick={() => onUpdatePassword("staff")}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs transition cursor-pointer disabled:opacity-50"
              >
                {updatingStaffPass ? "Saving..." : "Update"}
              </button>
            </div>
          </div>

          {/* Master Founder Key Note */}
          <div className="text-[11px] text-text-muted bg-amber-500/10 border border-amber-500/20 p-3 rounded-xl flex items-start gap-2">
            <span className="text-base">💡</span>
            <div>
              <strong>Master SuperAdmin Override:</strong> You never need any library&apos;s password. You can always sign into any library using your founder master passcode or click <strong>Enter Now</strong> above.
            </div>
          </div>

          <div className="pt-2 border-t border-panel-border flex items-center justify-end">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-panel-border font-semibold hover:bg-neutral-100 dark:hover:bg-neutral-800 transition cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
