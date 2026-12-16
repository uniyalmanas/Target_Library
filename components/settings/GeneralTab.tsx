"use client";

import React from "react";

interface GeneralTabProps {
  name: string;
  setName: (val: string) => void;
  city: string;
  setCity: (val: string) => void;
  phone: string;
  setPhone: (val: string) => void;
  address: string;
  setAddress: (val: string) => void;
}

export default function GeneralTab({
  name,
  setName,
  city,
  setCity,
  phone,
  setPhone,
  address,
  setAddress,
}: GeneralTabProps) {
  return (
    <div className="space-y-6">
      <div className="bg-card-bg border border-panel-border rounded-2xl p-5 shadow-sm space-y-4">
        <div>
          <h2 className="text-base font-extrabold flex items-center gap-2">
            <span>🏢</span> Library Brand &amp; Contact Profile
          </h2>
          <p className="text-xs text-text-muted mt-0.5">
            Information displayed on student digital wallet cards, invoices, and passes.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
          <div>
            <label className="text-[11px] font-bold text-text-muted uppercase tracking-wider block mb-1">
              Library Name *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full bg-background border border-panel-border rounded-xl px-3 py-2 text-sm text-text-main focus:outline-none focus:ring-2 focus:ring-rose-500 font-bold"
            />
          </div>

          <div>
            <label className="text-[11px] font-bold text-text-muted uppercase tracking-wider block mb-1">
              City / Branch
            </label>
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="w-full bg-background border border-panel-border rounded-xl px-3 py-2 text-sm text-text-main focus:outline-none focus:ring-2 focus:ring-rose-500"
            />
          </div>

          <div>
            <label className="text-[11px] font-bold text-text-muted uppercase tracking-wider block mb-1">
              Official Helpdesk Phone
            </label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full bg-background border border-panel-border rounded-xl px-3 py-2 text-sm font-mono text-text-main focus:outline-none focus:ring-2 focus:ring-rose-500"
            />
          </div>

          <div>
            <label className="text-[11px] font-bold text-text-muted uppercase tracking-wider block mb-1">
              Full Address
            </label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full bg-background border border-panel-border rounded-xl px-3 py-2 text-sm text-text-main focus:outline-none focus:ring-2 focus:ring-rose-500"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
