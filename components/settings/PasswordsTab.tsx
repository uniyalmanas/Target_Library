"use client";

import React from "react";

interface PasswordsTabProps {
  passwordErrorMessage: string | null;
  newStaffPassword: string;
  setNewStaffPassword: (val: string) => void;
  confirmStaffPassword: string;
  setConfirmStaffPassword: (val: string) => void;
  showNewStaffPass: boolean;
  setShowNewStaffPass: React.Dispatch<React.SetStateAction<boolean>>;
  savingStaffPass: boolean;
  staffPassSuccess: boolean;
  handleUpdateStaffPassword: (e: React.FormEvent) => void;
  newOwnerPassword: string;
  setNewOwnerPassword: (val: string) => void;
  showNewOwnerPass: boolean;
  setShowNewOwnerPass: React.Dispatch<React.SetStateAction<boolean>>;
  savingOwnerPass: boolean;
  ownerPassSuccess: boolean;
  handleUpdateOwnerPassword: (e: React.FormEvent) => void;
  ownerEmailInput: string;
  setOwnerEmailInput: (val: string) => void;
  savingOwnerEmail: boolean;
  ownerEmailSuccess: boolean;
  handleUpdateOwnerEmail: (e: React.FormEvent) => void;
}

export default function PasswordsTab({
  passwordErrorMessage,
  newStaffPassword,
  setNewStaffPassword,
  confirmStaffPassword,
  setConfirmStaffPassword,
  showNewStaffPass,
  setShowNewStaffPass,
  savingStaffPass,
  staffPassSuccess,
  handleUpdateStaffPassword,
  newOwnerPassword,
  setNewOwnerPassword,
  showNewOwnerPass,
  setShowNewOwnerPass,
  savingOwnerPass,
  ownerPassSuccess,
  handleUpdateOwnerPassword,
  ownerEmailInput,
  setOwnerEmailInput,
  savingOwnerEmail,
  ownerEmailSuccess,
  handleUpdateOwnerEmail,
}: PasswordsTabProps) {
  return (
    <div className="space-y-6">
      {passwordErrorMessage && (
        <div className="p-3.5 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-bold flex items-center gap-2">
          <span>⚠️</span> {passwordErrorMessage}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Card 1: Front-Desk Staff Passcode */}
        <div className="bg-card-bg border border-panel-border rounded-2xl p-5 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <span className="text-xl p-2 rounded-xl bg-rose-500/10 border border-rose-500/20">
                  💻
                </span>
                <div>
                  <h3 className="font-extrabold text-sm text-text-main">
                    Desk Staff Passcode
                  </h3>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                    Receptionist Access
                  </span>
                </div>
              </div>
            </div>

            <p className="text-xs text-text-muted leading-relaxed mb-5">
              Give this password to your front-desk librarians and staff. They can manage the seat grid, admit students, and create receipts, but <span className="font-semibold text-text-main">cannot</span> change pricing or view owner revenue settings.
            </p>

            <form onSubmit={handleUpdateStaffPassword} className="space-y-3.5">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-bold text-text-muted uppercase tracking-wider block">
                    New Staff Passcode
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowNewStaffPass((prev) => !prev)}
                    className="text-[11px] font-bold text-rose-600 dark:text-rose-400 hover:underline flex items-center gap-1 cursor-pointer select-none"
                  >
                    <span>{showNewStaffPass ? "🙈 Hide" : "👁️ Show"}</span>
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showNewStaffPass ? "text" : "password"}
                    placeholder="Minimum 6 characters"
                    value={newStaffPassword}
                    onChange={(e) => setNewStaffPassword(e.target.value)}
                    required
                    minLength={6}
                    className="w-full bg-background border border-panel-border rounded-xl pl-3 pr-10 py-2 text-sm text-text-main focus:outline-none focus:ring-2 focus:ring-rose-500 font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewStaffPass((prev) => !prev)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-main text-sm transition select-none cursor-pointer"
                    title={showNewStaffPass ? "Hide password" : "Show password"}
                    aria-label={showNewStaffPass ? "Hide password" : "Show password"}
                  >
                    {showNewStaffPass ? "🙈" : "👁️"}
                  </button>
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold text-text-muted uppercase tracking-wider block mb-1">
                  Confirm Staff Passcode
                </label>
                <input
                  type={showNewStaffPass ? "text" : "password"}
                  placeholder="Re-enter passcode"
                  value={confirmStaffPassword}
                  onChange={(e) => setConfirmStaffPassword(e.target.value)}
                  required
                  minLength={6}
                  className="w-full bg-background border border-panel-border rounded-xl px-3 py-2 text-sm text-text-main focus:outline-none focus:ring-2 focus:ring-rose-500 font-mono"
                />
              </div>

              {staffPassSuccess && (
                <div className="p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center gap-1.5 animate-in fade-in">
                  <span>✅</span> Staff passcode updated successfully!
                </div>
              )}

              <button
                type="submit"
                disabled={savingStaffPass || !newStaffPassword.trim()}
                className="w-full mt-2 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs shadow-sm transition active:scale-95 disabled:opacity-50 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {savingStaffPass ? (
                  <>
                    <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                    Saving Staff Passcode...
                  </>
                ) : (
                  <>🔑 Update Staff Passcode</>
                )}
              </button>
            </form>
          </div>

          <div className="mt-4 pt-3 border-t border-panel-border text-[11px] text-text-muted">
            Set a strong passcode for daily desk operations.
          </div>
        </div>

        {/* Card 2: Library Owner Master Password */}
        <div className="bg-card-bg border border-panel-border rounded-2xl p-5 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <span className="text-xl p-2 rounded-xl bg-sky-500/10 border border-sky-500/20">
                  👑
                </span>
                <div>
                  <h3 className="font-extrabold text-sm text-text-main">
                    Owner Master Password
                  </h3>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400">
                    Owner Full Access
                  </span>
                </div>
              </div>
            </div>

            <p className="text-xs text-text-muted leading-relaxed mb-5">
              This master password unlocks your Library Settings, Shift Timings, Soundbox UPI ID, and Fee Configuration. Keep this strictly private.
            </p>

            <form onSubmit={handleUpdateOwnerPassword} className="space-y-3.5">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-bold text-text-muted uppercase tracking-wider block">
                    New Owner Password
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowNewOwnerPass((prev) => !prev)}
                    className="text-[11px] font-bold text-sky-600 dark:text-sky-400 hover:underline flex items-center gap-1 cursor-pointer select-none"
                  >
                    <span>{showNewOwnerPass ? "🙈 Hide" : "👁️ Show"}</span>
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showNewOwnerPass ? "text" : "password"}
                    placeholder="Minimum 6 characters"
                    value={newOwnerPassword}
                    onChange={(e) => setNewOwnerPassword(e.target.value)}
                    required
                    minLength={6}
                    className="w-full bg-background border border-panel-border rounded-xl pl-3 pr-10 py-2 text-sm text-text-main focus:outline-none focus:ring-2 focus:ring-sky-500 font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewOwnerPass((prev) => !prev)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-main text-sm transition select-none cursor-pointer"
                    title={showNewOwnerPass ? "Hide password" : "Show password"}
                    aria-label={showNewOwnerPass ? "Hide password" : "Show password"}
                  >
                    {showNewOwnerPass ? "🙈" : "👁️"}
                  </button>
                </div>
              </div>

              {ownerPassSuccess && (
                <div className="p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center gap-1.5 animate-in fade-in">
                  <span>✅</span> Owner password updated successfully!
                </div>
              )}

              <button
                type="submit"
                disabled={savingOwnerPass || !newOwnerPassword.trim()}
                className="w-full mt-2 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs shadow-sm transition active:scale-95 disabled:opacity-50 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {savingOwnerPass ? (
                  <>
                    <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                    Saving Master Password...
                  </>
                ) : (
                  <>🛡️ Update Master Password</>
                )}
              </button>
            </form>
          </div>

          <div className="mt-4 pt-3 border-t border-panel-border text-[11px] text-text-muted">
            Keep your owner master password private and unique.
          </div>
        </div>

        {/* Card 3: Connected Google Account / Owner Email */}
        <div className="md:col-span-2 bg-card-bg border border-panel-border rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <span className="text-xl p-2 rounded-xl bg-amber-500/10 border border-amber-500/20">
                🔐
              </span>
              <div>
                <h3 className="font-extrabold text-sm text-text-main">
                  Connected Google Account (1-Click Owner Login)
                </h3>
                <span className="text-[10px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                  Google OAuth &amp; Password Recovery
                </span>
              </div>
            </div>
          </div>

          <p className="text-xs text-text-muted leading-relaxed mb-4">
            Link your personal or business Google account email. You can then sign into this library using <span className="font-semibold text-text-main">&quot;Continue with Google&quot;</span> without needing to enter any passcode, and easily recover owner access if forgotten.
          </p>

          <form onSubmit={handleUpdateOwnerEmail} className="space-y-3.5 max-w-xl">
            <div>
              <label className="block text-[11px] font-bold text-text-muted uppercase tracking-wider mb-1.5">
                Owner Google Email Address
              </label>
              <div className="flex gap-2">
                <input
                  type="email"
                  name="owner_email"
                  autoComplete="email"
                  placeholder="e.g. yourname@gmail.com"
                  value={ownerEmailInput}
                  onChange={(e) => setOwnerEmailInput(e.target.value)}
                  className="flex-1 bg-background border border-panel-border rounded-xl px-3.5 py-2 text-xs font-mono text-text-main focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
                <button
                  type="submit"
                  disabled={savingOwnerEmail || !ownerEmailInput.trim()}
                  className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs shadow-sm transition active:scale-95 disabled:opacity-50 shrink-0 cursor-pointer"
                >
                  {savingOwnerEmail ? "Saving..." : "Link Google Email"}
                </button>
              </div>
            </div>
            {ownerEmailSuccess && (
              <div className="p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center gap-1.5 animate-in fade-in">
                <span>✅</span> Owner Google account email saved! You can now sign in with Google.
              </div>
            )}
          </form>
        </div>
      </div>

      {/* Security Advisory Callout */}
      <div className="bg-neutral-500/5 border border-panel-border rounded-2xl p-4 text-xs text-text-muted flex items-start gap-3">
        <span className="text-base">💡</span>
        <p className="leading-relaxed">
          <span className="font-bold text-text-main">Instant Credential Sync:</span> Password updates take effect immediately across all sessions. Staff and owner can log in with their newly assigned credentials from the universal login portal or direct library link.
        </p>
      </div>
    </div>
  );
}
