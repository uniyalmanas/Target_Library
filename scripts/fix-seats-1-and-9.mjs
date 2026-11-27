import dns from "node:dns";
dns.setDefaultResultOrder("ipv4first");

import { createClient } from "@supabase/supabase-js";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, "..");
const workspaceRoot = path.resolve(projectRoot, "..");

const supabaseUrl = "https://yokxobybxdhmqijnipyx.supabase.co";
const supabaseKey = "sb_publishable_eFb_J4TDzQqY6UTjUsX5og_UKrcJqa3";
const supabase = createClient(supabaseUrl, supabaseKey);

async function fixSeats() {
  console.log("==================================================");
  console.log("  FIXING SEAT 1 & SEAT 9 CONFLICTS IN TARGET LIBRARY");
  console.log("==================================================");

  // 1. Fix Seat 1:
  // - Purge Canary test probe receipt #999999 (vacate and set past end date)
  console.log("\n1. Vacating Canary test receipt #999999 on Seat 1...");
  const { data: canaryRes, error: canaryErr } = await supabase
    .from("receipts")
    .update({ is_vacated: true, end_date: "2026-11-25" })
    .eq("receipt_no", 999999)
    .select();
  if (canaryErr) console.error("Error vacating Canary:", canaryErr.message);
  else console.log("✓ Canary receipt #999999 vacated successfully:", canaryRes?.length);

  // - Vacate Roshni (#633) expired receipt #981 (ended Nov 2, 2026, student marked 'LEFT' in Fee Chart)
  console.log("\n2. Vacating Roshni (#633) expired receipt #981 on Seat 1...");
  const { data: roshniRes, error: roshniErr } = await supabase
    .from("receipts")
    .update({ is_vacated: true })
    .eq("receipt_no", 981)
    .select();
  if (roshniErr) console.error("Error vacating Roshni:", roshniErr.message);
  else console.log("✓ Roshni receipt #981 vacated successfully:", roshniRes?.length);

  // 2. Fix Seat 9:
  // - Vacate Archana (#1147) synthetic receipt #1095 on Seat 9
  console.log("\n3. Vacating Archana (#1147) synthetic receipt #1095 on Seat 9...");
  const { data: archanaRes, error: archanaErr } = await supabase
    .from("receipts")
    .update({ is_vacated: true })
    .eq("receipt_no", 1095)
    .select();
  if (archanaErr) console.error("Error vacating Archana:", archanaErr.message);
  else console.log("✓ Archana receipt #1095 vacated successfully:", archanaRes?.length);

  // 3. Verification
  console.log("\n==================================================");
  console.log("  VERIFYING SEAT 1 AND SEAT 9 IN LIVE SUPABASE");
  console.log("==================================================");

  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

  const cutoffDate = "2026-10-13";

  const { data: recs, error: fetchErr } = await supabase
    .from("receipts")
    .select("receipt_no, student_id, seat_id, subscription_type, shift_type, start_date, end_date, is_vacated, members(student_id, name, phone)")
    .eq("library_id", "00000000-0000-0000-0000-000000000001")
    .in("seat_id", [1, 9])
    .gte("end_date", cutoffDate);

  if (fetchErr) {
    console.error("Fetch verification error:", fetchErr.message);
    return;
  }

  // Apply seats route filter
  const nonVacated = (recs || []).filter(r => !r.is_vacated && r.shift_type !== "floating");

  const seat1Active = nonVacated.filter(r => r.seat_id === 1);
  const seat9Active = nonVacated.filter(r => r.seat_id === 9);

  console.log(`\nActive / Visible Students on Seat 1: ${seat1Active.length}`);
  if (seat1Active.length === 0) {
    console.log("✓ Seat 1 is now completely FREE and ready for allocation!");
  } else {
    for (const r of seat1Active) {
      console.log(`  - Student #${r.student_id} (${r.members?.name}) | ${r.subscription_type} | ${r.start_date} to ${r.end_date}`);
    }
  }

  console.log(`\nActive / Visible Students on Seat 9: ${seat9Active.length}`);
  if (seat9Active.length === 1 && seat9Active[0].student_id === 1353) {
    console.log(`✓ Seat 9 is now cleanly allocated to a single student: ${seat9Active[0].members?.name} (Receipt #${seat9Active[0].receipt_no}, valid until ${seat9Active[0].end_date})`);
  } else {
    for (const r of seat9Active) {
      console.log(`  - Student #${r.student_id} (${r.members?.name}) | ${r.subscription_type} | ${r.start_date} to ${r.end_date}`);
    }
  }
}

fixSeats().catch(console.error);
