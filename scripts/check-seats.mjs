import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { createClient } from "@supabase/supabase-js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, "..");
const workspaceRoot = path.resolve(projectRoot, "..");

const supabaseUrl = "https://yokxobybxdhmqijnipyx.supabase.co";
const supabaseKey = "sb_publishable_eFb_J4TDzQqY6UTjUsX5og_UKrcJqa3";
const supabase = createClient(supabaseUrl, supabaseKey);

async function checkSeats() {
  console.log("=== SUPABASE ACTIVE & RECENT RECEIPTS FOR SEAT 1 & 9 ===");
  const { data: receipts, error } = await supabase
    .from("receipts")
    .select("*")
    .in("seat_no", [1, 9, "1", "9"])
    .order("seat_no", { ascending: true });

  if (error) {
    console.error("Error fetching receipts:", error);
  } else {
    console.log(`Found ${receipts.length} receipts for seats 1 & 9:`);
    for (const r of receipts) {
      console.log(`Receipt #${r.receipt_no} | Student #${r.student_id} (${r.student_name}) | Seat ${r.seat_no} | Shift: ${r.plan || r.time_slot} | Date: ${r.start_date} to ${r.end_date} | vacated: ${r.is_vacated} | remarks: ${r.remarks}`);
    }
  }

  // Also check members associated with these receipts
  const studentIds = receipts ? [...new Set(receipts.map(r => r.student_id))] : [];
  if (studentIds.length > 0) {
    const { data: members } = await supabase
      .from("members")
      .select("*")
      .in("student_id", studentIds);
    console.log("\n=== MEMBERS FOR THOSE RECEIPTS ===");
    for (const m of (members || [])) {
      console.log(`Member #${m.student_id}: ${m.name} | Phone: ${m.contact} | Joining: ${m.joining_date} | Seat: ${m.seat_no} | Shift: ${m.shift_type} | Active: ${m.is_active}`);
    }
  }

  // Check backup files for seat 1 and seat 9
  console.log("\n=== CHECKING BACKUP FILES ===");
  const backupPath = path.join(workspaceRoot, "backups", "backup-target-library-latest.json");
  if (fs.existsSync(backupPath)) {
    const backup = JSON.parse(fs.readFileSync(backupPath, "utf-8"));
    const bReceipts = backup.receipts?.filter(r => r.seat_no == 1 || r.seat_no == 9 || r.seat_no == "1" || r.seat_no == "9");
    console.log(`In backup-target-library-latest.json: ${bReceipts?.length} receipts`);
    for (const r of (bReceipts || [])) {
      console.log(`  Receipt #${r.receipt_no} | Student #${r.student_id} (${r.student_name}) | Seat ${r.seat_no} | Shift: ${r.plan || r.time_slot} | ${r.start_date} to ${r.end_date} | vacated: ${r.is_vacated}`);
    }
  }

  const rosterPath = path.join(workspaceRoot, "scratch", "active-students-roster.json");
  if (fs.existsSync(rosterPath)) {
    const roster = JSON.parse(fs.readFileSync(rosterPath, "utf-8"));
    const s1 = roster.filter(r => r.seat == 1 || r.seat == "1" || r.seat_no == 1 || r.seat_no == "1" || r.seat == 9 || r.seat == "9" || r.seat_no == 9 || r.seat_no == "9");
    console.log(`\nIn active-students-roster.json matching seat 1 or 9:`, JSON.stringify(s1, null, 2));
  }

  const phoneBackupPath = path.join(workspaceRoot, "scratch", "phone-storage-backup.json");
  if (fs.existsSync(phoneBackupPath)) {
    const phoneBackup = JSON.parse(fs.readFileSync(phoneBackupPath, "utf-8"));
    // check receipts in phone backup
    const pReceipts = (phoneBackup.receipts || phoneBackup.active_receipts || []).filter(r => r.seat_no == 1 || r.seat_no == 9 || r.seat == 1 || r.seat == 9);
    console.log(`\nIn phone-storage-backup.json matching seat 1 or 9:`, pReceipts.length);
    for (const r of pReceipts) {
      console.log(`  Phone: Receipt #${r.receipt_no || r.id} | Student: ${r.student_name || r.name} (${r.student_id}) | Seat: ${r.seat_no || r.seat} | Shift: ${r.plan || r.shift} | ${r.start_date || r.joining_date} to ${r.end_date} | vacated: ${r.is_vacated}`);
    }
  }

  const tabletBackupPath = path.join(workspaceRoot, "scratch", "tablet-storage-backup (1).json");
  if (fs.existsSync(tabletBackupPath)) {
    const tabBackup = JSON.parse(fs.readFileSync(tabletBackupPath, "utf-8"));
    const tReceipts = (tabBackup.receipts || tabBackup.active_receipts || []).filter(r => r.seat_no == 1 || r.seat_no == 9 || r.seat == 1 || r.seat == 9);
    console.log(`\nIn tablet-storage-backup.json matching seat 1 or 9:`, tReceipts.length);
    for (const r of tReceipts) {
      console.log(`  Tablet: Receipt #${r.receipt_no || r.id} | Student: ${r.student_name || r.name} (${r.student_id}) | Seat: ${r.seat_no || r.seat} | Shift: ${r.plan || r.shift} | ${r.start_date || r.joining_date} to ${r.end_date} | vacated: ${r.is_vacated}`);
    }
  }
}

checkSeats().catch(console.error);
