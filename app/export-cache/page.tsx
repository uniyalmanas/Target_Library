"use client";

import { useEffect, useState } from "react";

export default function ExportCachePage() {
  const [data, setData] = useState<any[]>([]);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const all: any[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.includes("libraryos")) {
        try {
          all.push({ key: k, data: JSON.parse(localStorage.getItem(k) || "") });
        } catch {
          all.push({ key: k, data: localStorage.getItem(k) });
        }
      }
    }
    setData(all);
  }, []);

  const handleDownload = () => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "tablet-storage-backup.json";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(JSON.stringify(data, null, 2));
    setCopied(true);
    setTimeout(() => setCopied(false), 3000);
  };

  return (
    <div className="min-h-screen bg-slate-900 text-white p-6 flex flex-col items-center justify-center space-y-6">
      <div className="bg-slate-800 border border-slate-700 rounded-3xl p-8 max-w-lg w-full text-center space-y-4 shadow-2xl">
        <div className="text-4xl">📦</div>
        <h1 className="text-xl font-bold">Tablet Local Storage Export</h1>
        <p className="text-sm text-slate-400">
          Found <strong className="text-emerald-400 font-mono text-base">{data.length}</strong> stored cache keys on this tablet!
        </p>

        <div className="pt-4 space-y-3">
          <button
            onClick={handleDownload}
            className="w-full py-3.5 px-6 rounded-2xl bg-emerald-600 hover:bg-emerald-500 font-bold text-sm shadow-lg transition active:scale-95 cursor-pointer flex items-center justify-center gap-2"
          >
            <span>⬇️</span> Download tablet-storage-backup.json
          </button>

          <button
            onClick={handleCopy}
            className="w-full py-3 px-6 rounded-2xl bg-slate-700 hover:bg-slate-600 font-bold text-xs text-slate-300 transition active:scale-95 cursor-pointer"
          >
            {copied ? "✅ Copied to Clipboard!" : "📋 Copy All Data to Clipboard"}
          </button>
        </div>
      </div>
    </div>
  );
}
