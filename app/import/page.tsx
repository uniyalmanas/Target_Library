"use client";
import { getTodayIST } from "@/lib/dates";

import { useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import ExcelJS from "exceljs";

interface ParsedRow {
  student_id?: number;
  name: string;
  phone?: string;
  seat_number: number;
  subscription_type: "full_day" | "half_day";
  shift_type?: "shift_1" | "shift_2" | "shift_3" | "morning" | "evening";
  has_sheet?: boolean;
  amount_paid: number;
  start_date: string;
  _error?: string;
}

const TEMPLATE_HEADERS = [
  "student_id",
  "name",
  "phone",
  "seat_number",
  "subscription_type",
  "shift_type",
  "has_sheet",
  "amount_paid",
  "start_date",
];

async function downloadTemplate() {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Members");
  ws.addRow(TEMPLATE_HEADERS);
  ws.addRow([
    "", "Sample Student", "9876543210", 154, "full_day", "", "TRUE", 900,
    getTodayIST(),
  ]);
  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "library_import_template.xlsx";
  a.click();
  URL.revokeObjectURL(url);
}

function excelDateToISO(value: unknown): string {
  if (value instanceof Date && !isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }
  if (typeof value === "number") {
    const utcMs = Date.UTC(1899, 11, 30) + Math.round(value) * 86400000;
    return new Date(utcMs).toISOString().slice(0, 10);
  }
  return String(value ?? "");
}

function parseLedgerDate(value: unknown): string | null {
  if (!value) return null;
  if (typeof value === "number" || value instanceof Date) {
    return excelDateToISO(value);
  }
  const str = String(value).trim();
  const match = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (match) {
    const day = String(match[1]).padStart(2, "0");
    const month = String(match[2]).padStart(2, "0");
    const year = match[3];
    return `${year}-${month}-${day}`;
  }
  return null;
}

function parseCsvRows(text: string): string[][] {
  const result: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      result.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    result.push(row);
  }
  return result;
}

function ImportContent() {
  const searchParams = useSearchParams();
  const slug = searchParams.get("slug") || "target-library";

  const [rows, setRows] = useState<ParsedRow[]>([]);
  const [committing, setCommitting] = useState(false);
  const [results, setResults] = useState<{ row: number; status: string; message?: string }[] | null>(null);

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    const lowerName = file.name.toLowerCase();
    if (!lowerName.endsWith(".csv") && !lowerName.endsWith(".xlsx")) {
      alert("Please upload a .csv or .xlsx file.");
      e.target.value = "";
      return;
    }

    const MAX_IMPORT_BYTES = 10 * 1024 * 1024; // 10 MB
    if (file.size > MAX_IMPORT_BYTES) {
      alert("File is too large. Maximum supported import size is 10 MB.");
      e.target.value = "";
      return;
    }

    let sheetName = "Sheet1";
    let rowsAOA: unknown[][] = [];

    if (lowerName.endsWith(".csv")) {
      const text = await file.text();
      rowsAOA = parseCsvRows(text);
    } else {
      const arrayBuffer = await file.arrayBuffer();
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(arrayBuffer);
      const sheet = wb.worksheets[0];
      if (!sheet) return;
      sheetName = sheet.name || "Sheet1";
      sheet.eachRow({ includeEmpty: false }, (row) => {
        const vals = Array.isArray(row.values) ? row.values.slice(1) : [];
        rowsAOA.push(
          vals.map((v) =>
            v && typeof v === "object" && "result" in v
              ? (v as { result: unknown }).result
              : (v ?? "")
          )
        );
      });
    }

    let headerRowIndex = -1;
    let headers: string[] = [];

    // Scan first 10 rows to find header row containing custom column names
    for (let i = 0; i < Math.min(rowsAOA.length, 10); i++) {
      const row = rowsAOA[i];
      const normalized = row.map((cell) => String(cell || "").toUpperCase().trim());
      if (normalized.includes("ID NO.") || normalized.includes("NAME") || normalized.includes("SEAT NO.")) {
        headerRowIndex = i;
        headers = normalized;
        break;
      }
    }

    // Mode A: Custom Ledger Importer Mode
    if (headerRowIndex !== -1) {
      // Auto-detect shift type by looking at sheet name and rows above headers
      const shiftText = (
        sheetName +
        " " +
        rowsAOA
          .slice(0, headerRowIndex)
          .map((row) => row.join(" "))
          .join(" ")
      ).toUpperCase();

      let subscriptionType: "full_day" | "half_day" = "full_day";
      let shiftType: "shift_1" | "shift_2" | "shift_3" | undefined = undefined;

      if (shiftText.includes("SHIFT 1") || shiftText.includes("MORNING") || shiftText.includes("6AM")) {
        subscriptionType = "half_day";
        shiftType = "shift_1";
      } else if (shiftText.includes("SHIFT 2") || shiftText.includes("EVENING") || shiftText.includes("2PM")) {
        subscriptionType = "half_day";
        shiftType = "shift_2";
      } else if (shiftText.includes("SHIFT 3") || shiftText.includes("NIGHT") || shiftText.includes("4PM")) {
        subscriptionType = "half_day";
        shiftType = "shift_3";
      } else {
        subscriptionType = "full_day";
      }

      const idIdx = headers.indexOf("ID NO.");
      const nameIdx = headers.indexOf("NAME");
      const joiningDateIdx = headers.indexOf("JOINING DATE");
      const seatIdx = headers.indexOf("SEAT NO.");

      const monthNames = [
        "JANUARY", "FEBRUARY", "MARCH", "APRIL", "MAY", "JUNE",
        "JULY", "AUGUST", "SEPTEMBER", "OCTOBER", "NOVEMBER", "DECEMBER",
      ];
      const shortMonthNames = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

      const parsed: ParsedRow[] = [];

      for (let i = headerRowIndex + 1; i < rowsAOA.length; i++) {
        const row = rowsAOA[i];
        if (!row || row.length === 0) continue;

        const name = String(row[nameIdx] || "").trim();
        const seat_number = row[seatIdx] ? Number(row[seatIdx]) : 0;
        const student_id = row[idIdx] ? Number(row[idIdx]) : undefined;
        const joiningDateRaw = row[joiningDateIdx];

        // Skip completely empty rows
        if (!name && !seat_number) continue;

        let error = "";
        if (!name) error = "Missing name";
        if (!seat_number) error = "Missing seat_number";

        // Find the active month payment in row cells matching month headers
        let amount_paid = 0;
        for (let colIdx = 0; colIdx < headers.length; colIdx++) {
          const headerCell = headers[colIdx];
          const cellValue = String(row[colIdx] || "").trim();

          const isMonth =
            monthNames.includes(headerCell) ||
            shortMonthNames.includes(headerCell) ||
            monthNames.some((m) => headerCell.includes(m)) ||
            shortMonthNames.some((m) => headerCell.includes(m));

          if (isMonth && cellValue && !isNaN(Number(cellValue)) && Number(cellValue) > 0) {
            amount_paid = Number(cellValue);
          }
        }

        if (amount_paid === 0) {
          error = "No active monthly payment found in ledger columns";
        }

        // Deduce sheet space addon status based on rate and shift type
        let has_sheet = false;
        if (subscriptionType === "full_day") {
          if (amount_paid >= 1200) has_sheet = true;
        } else if (shiftType === "shift_3") {
          if (amount_paid >= 800) has_sheet = true;
        } else if (amount_paid >= 900) {
          has_sheet = true;
        }

        let start_date = getTodayIST();
        if (joiningDateRaw) {
          const parsedDate = parseLedgerDate(joiningDateRaw);
          if (parsedDate) start_date = parsedDate;
        }

        parsed.push({
          student_id,
          name,
          seat_number,
          subscription_type: subscriptionType,
          shift_type: shiftType,
          has_sheet,
          amount_paid,
          start_date,
          _error: error,
        });
      }

      setRows(parsed);
      setResults(null);
      return;
    }

    // Mode B: Standard Template Parser
    const templateHeaders = (rowsAOA[0] || []).map((h) => String(h ?? "").trim());
    const json: Record<string, unknown>[] = rowsAOA.slice(1).map((row) => {
      const obj: Record<string, unknown> = {};
      templateHeaders.forEach((h, idx) => {
        if (h) obj[h] = row[idx] ?? "";
      });
      return obj;
    });
    const parsed: ParsedRow[] = json.map((r) => {
      let error = "";
      if (!r.name) error = "Missing name";
      if (!r.seat_number) error = "Missing seat_number";
      if (!r.amount_paid) error = "Missing amount_paid";
      const subType = String(r.subscription_type || "");
      if (!["full_day", "half_day"].includes(subType)) error = "Invalid subscription_type";

      return {
        student_id: r.student_id ? Number(r.student_id) : undefined,
        name: String(r.name || ""),
        phone: r.phone ? String(r.phone) : undefined,
        seat_number: Number(r.seat_number),
        subscription_type: subType === "half_day" ? "half_day" : "full_day",
        shift_type: r.shift_type ? (String(r.shift_type) as ParsedRow["shift_type"]) : undefined,
        has_sheet: String(r.has_sheet).toUpperCase() === "TRUE",
        amount_paid: Number(r.amount_paid),
        start_date: r.start_date ? excelDateToISO(r.start_date) : getTodayIST(),
        _error: error,
      };
    });
    setRows(parsed);
    setResults(null);
  }

  async function handleCommit() {
    setCommitting(true);
    const validRows = rows.filter((r) => !r._error);
    const res = await fetch("/api/import", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rows: validRows, slug }),
    });
    const data = await res.json();
    setResults(data.results);
    setCommitting(false);
  }

  const errorCount = rows.filter((r) => r._error).length;

  return (
    <div className="w-full max-w-[96vw] 2xl:max-w-[1750px] mx-auto px-4 md:px-8 py-6 space-y-6">
      <div className="bg-panel-bg border border-panel-border rounded-2xl p-6 backdrop-blur-md">
        <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-rose-500 shadow-[0_0_10px_rgba(244,63,94,0.5)]" />
          Bulk Data Migration
        </h1>
        <p className="text-xs text-text-muted mt-1">Upload a library register spreadsheet (Excel/CSV) to mass import member profiles and space reservations.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Actions panel */}
        <div className="md:col-span-1 bg-panel-bg border border-panel-border rounded-2xl p-6 h-fit space-y-6">
          <div>
            <h2 className="text-sm font-bold uppercase tracking-wider text-text-muted mb-2">Step 1: Download Format</h2>
            <p className="text-xs text-text-muted mb-4">Ensure your spreadsheet columns exactly match our schema structure before uploading.</p>
            <button
              onClick={downloadTemplate}
              className="w-full text-center bg-panel-bg hover:bg-neutral-200 dark:hover:bg-neutral-800 text-rose-600 dark:text-rose-400 border border-panel-border font-semibold text-xs px-4 py-3 rounded-lg transition-all cursor-pointer flex items-center justify-center gap-2"
            >
              <span>📥</span> Download Excel Template
            </button>
          </div>

          <div className="pt-6 border-t border-panel-border">
            <h2 className="text-sm font-bold uppercase tracking-wider text-text-muted mb-3">Step 2: Upload File</h2>
            <div className="relative group border border-panel-border hover:border-rose-500/40 border-dashed rounded-xl p-6 text-center transition-all bg-panel-bg/30">
              <input
                type="file"
                accept=".xlsx,.csv"
                onChange={handleFile}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              />
              <div className="space-y-1">
                <span className="text-2xl">📄</span>
                <p className="text-xs text-foreground font-semibold">Click or Drag spreadsheet</p>
                <p className="text-[10px] text-text-muted">Supports .xlsx or .csv</p>
              </div>
            </div>
          </div>
        </div>

        {/* Preview Panel */}
        <div className="md:col-span-2 space-y-4">
          {rows.length > 0 ? (
            <div className="bg-panel-bg border border-panel-border rounded-2xl p-6 space-y-4">
              <div className="flex justify-between items-center flex-wrap gap-2">
                <p className="text-sm font-semibold text-foreground">
                  Spreadsheet Preview: <span className="font-mono text-text-details">{rows.length} rows parsed</span>
                </p>
                {errorCount > 0 ? (
                  <span className="text-xs font-semibold text-amber-700 dark:text-amber-400 bg-amber-500/10 border border-amber-500/25 px-2.5 py-1 rounded-full">
                    ⚠️ {errorCount} rows with errors (will be skipped)
                  </span>
                ) : (
                  <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/25 px-2.5 py-1 rounded-full">
                    ✅ All rows valid
                  </span>
                )}
              </div>

              <div className="overflow-x-auto border border-panel-border rounded-xl bg-card-bg">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="text-text-muted text-left border-b border-panel-border bg-panel-bg">
                      <th className="p-3">#</th>
                      <th className="p-3">Name</th>
                      <th className="p-3 text-center">Seat</th>
                      <th className="p-3">Subscription</th>
                      <th className="p-3 text-right">Amount</th>
                      <th className="p-3">Start Date</th>
                      <th className="p-3">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r, i) => (
                      <tr key={i} className={`border-b border-panel-border hover:bg-panel-bg/30 ${r._error ? "text-rose-600 dark:text-rose-400 bg-rose-500/5" : ""}`}>
                        <td className="p-3 font-mono text-text-muted">{i + 1}</td>
                        <td className="p-3 font-semibold">{r.name}</td>
                        <td className="p-3 text-center font-mono">{r.seat_number}</td>
                        <td className="p-3">
                          <span className={`px-1.5 py-0.5 rounded-md text-[9px] uppercase font-bold ${
                            r.subscription_type === "full_day"
                              ? "bg-rose-500/10 text-rose-600 dark:text-rose-400"
                              : "bg-amber-500/10 text-amber-700 dark:text-amber-400"
                          }`}>
                            {r.subscription_type === "full_day" ? "Full" : r.shift_type || "Half"}
                          </span>
                        </td>
                        <td className="p-3 text-right font-semibold">₹{r.amount_paid}</td>
                        <td className="p-3 font-mono text-text-details">{r.start_date}</td>
                        <td className="p-3">
                          {r._error ? (
                            <span className="text-[10px] font-bold text-rose-600 dark:text-rose-400 uppercase">{r._error}</span>
                          ) : (
                            <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 uppercase">Ready</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  onClick={handleCommit}
                  disabled={committing || errorCount === rows.length}
                  className="bg-rose-600 hover:bg-rose-500 text-white font-semibold text-xs px-5 py-3 rounded-lg shadow-md shadow-rose-600/10 transition-all hover:-translate-y-0.5 cursor-pointer disabled:opacity-50"
                >
                  {committing ? "Importing records..." : `Import ${rows.length - errorCount} Valid Rows`}
                </button>
              </div>
            </div>
          ) : (
            <div className="bg-panel-bg/30 border border-panel-border border-dashed rounded-2xl p-16 text-center space-y-2">
              <span className="text-4xl block">📊</span>
              <p className="text-sm font-semibold text-text-muted">No file uploaded yet</p>
              <p className="text-xs text-text-muted">Select or drop a spreadsheet template to preview data validation before database insertion.</p>
            </div>
          )}

          {results && (
            <div className="bg-panel-bg border border-panel-border rounded-2xl p-6 space-y-3">
              <h3 className="text-sm font-bold uppercase tracking-wider text-text-muted pb-2 border-b border-panel-border">Transaction Status Log</h3>
              <div className="space-y-2 font-mono text-xs max-h-48 overflow-y-auto">
                {results.map((r) => (
                  <p key={r.row} className={`p-2 rounded-md ${r.status === "ok" ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20" : "bg-rose-500/10 text-rose-700 dark:text-rose-400 border border-rose-500/20"}`}>
                    Row {r.row + 1}: {r.status === "ok" ? "Imported successfully" : r.message || "Failed"}
                  </p>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function ImportPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center p-4">
          <div className="w-8 h-8 border-3 border-rose-500 border-t-transparent rounded-full animate-spin"></div>
        </div>
      }
    >
      <ImportContent />
    </Suspense>
  );
}
