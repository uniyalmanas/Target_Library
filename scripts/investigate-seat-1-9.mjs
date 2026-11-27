import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, "..");
const workspaceRoot = path.resolve(projectRoot, "..");

const backupPath = path.join(workspaceRoot, "backups", "backup-target-library-latest.json");
const backup = JSON.parse(fs.readFileSync(backupPath, "utf-8"));

console.log("=== INVESTIGATION: SEAT 1 & SEAT 9 ===");

// 1. Inspect all receipts for Seat 1
console.log("\n--- SEAT 1 RECEIPTS ---");
const seat1Receipts = backup.receipts.filter(r => r.seat_id === 1);
for (const r of seat1Receipts) {
  const m = backup.members.find(x => x.student_id === r.student_id);
  console.log(`Receipt #${r.receipt_no}: Student #${r.student_id} (${m?.name}) | Sub: ${r.subscription_type} | Shift: ${r.shift_type} | Start: ${r.start_date} | End: ${r.end_date} | Vacated: ${r.is_vacated} | Amount: ${r.amount_paid}`);
}

// 2. Inspect all receipts for Seat 9
console.log("\n--- SEAT 9 RECEIPTS ---");
const seat9Receipts = backup.receipts.filter(r => r.seat_id === 9);
for (const r of seat9Receipts) {
  const m = backup.members.find(x => x.student_id === r.student_id);
  console.log(`Receipt #${r.receipt_no}: Student #${r.student_id} (${m?.name}) | Sub: ${r.subscription_type} | Shift: ${r.shift_type} | Start: ${r.start_date} | End: ${r.end_date} | Vacated: ${r.is_vacated} | Amount: ${r.amount_paid}`);
}

// 3. Search scratch directory for any mention of Archana or 1147 or Aman rawat or 1353 or Roshni or 633
console.log("\n--- SEARCHING HISTORICAL FILES ---");
const scratchDir = path.join(workspaceRoot, "scratch");
const scratchFiles = fs.readdirSync(scratchDir);

for (const file of scratchFiles) {
  if (!file.endsWith(".json")) continue;
  const content = fs.readFileSync(path.join(scratchDir, file), "utf-8");
  
  if (content.includes("1147") || content.toLowerCase().includes("archana")) {
    console.log(`Match for Archana/1147 in ${file}`);
  }
  if (content.includes("1353") || content.toLowerCase().includes("aman rawat")) {
    console.log(`Match for Aman Rawat/1353 in ${file}`);
  }
  if (content.includes("633") || content.toLowerCase().includes("roshni")) {
    console.log(`Match for Roshni/633 in ${file}`);
  }
}
