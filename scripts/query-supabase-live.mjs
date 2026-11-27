import { createClient } from "@supabase/supabase-js";

const supabaseUrl = "https://yokxobybxdhmqijnipyx.supabase.co";
const supabaseKey = "sb_publishable_eFb_J4TDzQqY6UTjUsX5og_UKrcJqa3";
const supabase = createClient(supabaseUrl, supabaseKey);

async function checkLive() {
  console.log("=== LIVE SUPABASE CHECK ===");

  // 1. Check Seat 1
  const { data: s1Receipts } = await supabase
    .from("receipts")
    .select("*, members(*)")
    .eq("seat_id", 1);
  console.log("\n--- LIVE SEAT 1 RECEIPTS ---", s1Receipts?.length);
  for (const r of (s1Receipts || [])) {
    console.log(`Receipt #${r.receipt_no}: Student #${r.student_id} (${r.members?.name}) | Sub: ${r.subscription_type} | Shift: ${r.shift_type} | ${r.start_date} to ${r.end_date} | vacated: ${r.is_vacated}`);
  }

  // 2. Check Seat 9
  const { data: s9Receipts } = await supabase
    .from("receipts")
    .select("*, members(*)")
    .eq("seat_id", 9);
  console.log("\n--- LIVE SEAT 9 RECEIPTS ---", s9Receipts?.length);
  for (const r of (s9Receipts || [])) {
    console.log(`Receipt #${r.receipt_no}: Student #${r.student_id} (${r.members?.name}) | Sub: ${r.subscription_type} | Shift: ${r.shift_type} | ${r.start_date} to ${r.end_date} | vacated: ${r.is_vacated}`);
  }

  // 3. Check for any other conflicts across all seats
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

  const { data: allActive } = await supabase
    .from("receipts")
    .select("*, members(*)")
    .eq("library_id", "00000000-0000-0000-0000-000000000001")
    .gte("end_date", today)
    .neq("is_vacated", true);

  console.log(`\n--- ALL ACTIVE RECEIPTS TODAY (${today}): ${allActive?.length} ---`);

  // Group by seat_id
  const bySeat = {};
  for (const r of (allActive || [])) {
    if (r.shift_type === "floating") continue;
    if (!bySeat[r.seat_id]) bySeat[r.seat_id] = [];
    bySeat[r.seat_id].push(r);
  }

  console.log("\n--- SEATS WITH MULTIPLE ACTIVE RECEIPTS (CONFLICTS) ---");
  for (const [seatId, list] of Object.entries(bySeat)) {
    // If more than 1 receipt, check if conflict (e.g. 2 full day, or overlapping shift)
    const fullDay = list.filter(r => r.subscription_type === "full_day");
    if (fullDay.length > 1) {
      console.log(`[CONFLICT] Seat ${seatId} has ${fullDay.length} FULL DAY receipts:`);
      for (const r of fullDay) {
        console.log(`   Receipt #${r.receipt_no}: Student #${r.student_id} (${r.members?.name}) | ${r.start_date} to ${r.end_date}`);
      }
    } else if (list.length > 2) {
      console.log(`[CHECK] Seat ${seatId} has ${list.length} receipts:`);
      for (const r of list) {
        console.log(`   Receipt #${r.receipt_no}: Student #${r.student_id} (${r.members?.name}) | Shift: ${r.shift_type} | ${r.start_date} to ${r.end_date}`);
      }
    }
  }
}

checkLive().catch(console.error);
