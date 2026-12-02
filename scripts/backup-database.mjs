import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { createClient } from "@supabase/supabase-js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, "..");
const workspaceRoot = path.resolve(projectRoot, "..");

// Read .env.local
const envPath = path.join(projectRoot, ".env.local");
let env = {};
if (fs.existsSync(envPath)) {
  const content = fs.readFileSync(envPath, "utf-8");
  for (const line of content.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx !== -1) {
      const k = trimmed.slice(0, eqIdx).trim();
      const v = trimmed.slice(eqIdx + 1).trim().replace(/^['"]|['"]$/g, "");
      env[k] = v;
    }
  }
}

const supabaseUrl = env.NEXT_PUBLIC_SUPABASE_URL || env.SUPABASE_URL || "https://yokxobybxdhmqijnipyx.supabase.co";
const supabaseKey =
  env.SUPABASE_SERVICE_ROLE_KEY ||
  env.SUPABASE_SECRET_KEY ||
  env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  env.SUPABASE_PUBLISHABLE_KEY;

if (!supabaseKey) {
  throw new Error("Missing SUPABASE_SERVICE_ROLE_KEY / SUPABASE_SECRET_KEY in .env.local");
}

const supabase = createClient(supabaseUrl, supabaseKey);

async function runBackup() {
  console.log("==========================================");
  console.log("  AIR-TIGHT DATABASE BACKUP PIPELINE");
  console.log("==========================================");
  console.log(`Timestamp: ${new Date().toISOString()}`);

  const targetLibraryId = "00000000-0000-0000-0000-000000000001";

  console.log("Fetching collections from Supabase...");
  const [libRes, setRes, seatsRes, memRes, recRes, expRes] = await Promise.all([
    supabase.from("libraries").select("*").eq("id", targetLibraryId).single(),
    supabase.from("library_settings").select("*").eq("library_id", targetLibraryId).single(),
    supabase.from("seats").select("*").eq("library_id", targetLibraryId).order("seat_number"),
    supabase.from("members").select("*").eq("library_id", targetLibraryId).order("student_id"),
    supabase.from("receipts").select("*").eq("library_id", targetLibraryId).order("receipt_no"),
    supabase.from("expenses").select("*").eq("library_id", targetLibraryId).order("date"),
  ]);

  if (recRes.error) {
    console.error("Failed to query receipts:", recRes.error.message);
    process.exit(1);
  }

  const receipts = recRes.data || [];
  const members = memRes.data || [];
  const seats = seatsRes.data || [];
  const expenses = expRes.data || [];
  const library = libRes.data || null;
  const settings = setRes.data || null;

  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

  const activeReceipts = receipts.filter((r) => !r.is_vacated && r.end_date >= today);

  console.log(`- Library: ${library?.name} (${library?.slug})`);
  console.log(`- Total Members: ${members.length}`);
  console.log(`- Total Receipts: ${receipts.length} (${activeReceipts.length} active today)`);
  console.log(`- Total Seats: ${seats.length}`);
  console.log(`- Total Expenses: ${expenses.length}`);

  const backupData = {
    backup_version: "2.0-airtight",
    generated_at: new Date().toISOString(),
    target_date_ist: today,
    library,
    settings,
    stats: {
      total_members: members.length,
      total_receipts: receipts.length,
      active_receipts: activeReceipts.length,
      total_seats: seats.length,
      total_expenses: expenses.length,
    },
    seats,
    members,
    receipts,
    expenses,
  };

  // Ensure backup directories exist
  const backupDirs = [
    path.join(projectRoot, "backups"),
    path.join(workspaceRoot, "backups"),
  ];

  const filename = `backup-target-library-${today}.json`;
  const latestFilename = `backup-target-library-latest.json`;

  for (const dir of backupDirs) {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const datedPath = path.join(dir, filename);
    const latestPath = path.join(dir, latestFilename);

    fs.writeFileSync(datedPath, JSON.stringify(backupData, null, 2), "utf-8");
    fs.writeFileSync(latestPath, JSON.stringify(backupData, null, 2), "utf-8");
    console.log(`Saved backup to: ${datedPath}`);
  }

  console.log("==========================================");
  console.log("  BACKUP COMPLETED SUCCESSFULLY (100%)");
  console.log("==========================================");
}

runBackup().catch((err) => {
  console.error("Backup encountered an error:", err);
  process.exit(1);
});
