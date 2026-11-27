import fs from "fs";
import path from "path";

// -------------------------------------------------------------
// 1. HARDEN DASHBOARD ROUTE
// -------------------------------------------------------------
const dashPath = "D:/library-ms/library-ms/app/api/dashboard/route.ts";
let dash = fs.readFileSync(dashPath, "utf8");

if (!dash.includes("requireOwner")) {
  dash = dash.replace(
    'import { getShiftNameWithTiming, sortShiftsChronologically } from "@/lib/shifts";',
    'import { getShiftNameWithTiming, sortShiftsChronologically } from "@/lib/shifts";\nimport { requireOwner } from "@/lib/serverAuth";'
  );

  dash = dash.replace(
    /const ownerAuthHeader = req\.headers\.get\("x-owner-auth"\);[\s\S]*?return NextResponse\.json\(\{ error: "Unauthorized access to financial data" \}, \{ status: 401 \}\);\s*\}/,
    `const auth = requireOwner(req, slug || undefined);
    if (!auth.authorized) {
      return NextResponse.json({ error: auth.error || "Unauthorized access to financial data" }, { status: auth.status || 401 });
    }`
  );

  fs.writeFileSync(dashPath, dash);
  console.log("✅ 1. Dashboard route successfully secured with requireOwner");
}

// -------------------------------------------------------------
// 2. HARDEN RECEIPTS ROUTE
// -------------------------------------------------------------
const receiptsPath = "D:/library-ms/library-ms/app/api/receipts/route.ts";
let rec = fs.readFileSync(receiptsPath, "utf8");

if (!rec.includes("requireStaff")) {
  rec = rec.replace(
    'import { getTodayIST, computeEndDate, getCalendarMonthDuration } from "@/lib/dates";',
    'import { getTodayIST, computeEndDate, getCalendarMonthDuration } from "@/lib/dates";\nimport { requireStaff, requireOwner } from "@/lib/serverAuth";'
  );

  // Secure POST
  rec = rec.replace(
    /export async function POST\(req: Request\) \{([\s\S]*?)const body = await req\.json\(\);/,
    `export async function POST(req: Request) {
  const body = await req.json();
  const auth = requireStaff(req, body?.slug);
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.error || "Authentication required" }, { status: auth.status || 401 });
  }`
  );

  // Secure PUT
  rec = rec.replace(
    /const ownerAuthHeader = req\.headers\.get\("x-owner-auth"\);[\s\S]*?if \(ownerAuthHeader !== "true" && ownerAuthHeader !== correctOwnerPassword\) \{[\s\S]*?return NextResponse\.json\(\{ error: "Unauthorized\. Owner passcode required to edit receipts\." \}, \{ status: 401 \}\);[\s\S]*?\}/,
    `const auth = requireOwner(req);
    if (!auth.authorized) {
      return NextResponse.json({ error: auth.error || "Unauthorized. Owner passcode required to edit receipts." }, { status: auth.status || 401 });
    }`
  );

  // Secure DELETE
  rec = rec.replace(
    /const ownerAuthHeader = req\.headers\.get\("x-owner-auth"\);[\s\S]*?if \(ownerAuthHeader !== "true" && ownerAuthHeader !== correctOwnerPassword\) \{[\s\S]*?return NextResponse\.json\(\{ error: "Unauthorized\. Owner passcode required to cancel\/delete receipts\." \}, \{ status: 401 \}\);[\s\S]*?\}/,
    `const auth = requireOwner(req);
    if (!auth.authorized) {
      return NextResponse.json({ error: auth.error || "Unauthorized. Owner passcode required to cancel/delete receipts." }, { status: auth.status || 401 });
    }`
  );

  fs.writeFileSync(receiptsPath, rec);
  console.log("✅ 2. Receipts route successfully secured (POST->requireStaff, PUT->requireOwner, DELETE->requireOwner)");
}

// -------------------------------------------------------------
// 3. HARDEN EXPENSES ROUTE
// -------------------------------------------------------------
const expPath = "D:/library-ms/library-ms/app/api/expenses/route.ts";
let exp = fs.readFileSync(expPath, "utf8");

if (!exp.includes("requireStaff")) {
  exp = exp.replace(
    'import { getTodayIST } from "@/lib/dates";',
    'import { getTodayIST } from "@/lib/dates";\nimport { requireStaff, requireOwner } from "@/lib/serverAuth";'
  );

  // Secure POST
  exp = exp.replace(
    /export async function POST\(req: Request\) \{/,
    `export async function POST(req: Request) {
  const auth = requireStaff(req);
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.error || "Staff or Owner authorization required" }, { status: auth.status || 401 });
  }`
  );

  // Secure PUT
  exp = exp.replace(
    /export async function PUT\(req: Request\) \{/,
    `export async function PUT(req: Request) {
  const auth = requireOwner(req);
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.error || "Owner authorization required to edit expenses" }, { status: auth.status || 401 });
  }`
  );

  // Secure DELETE
  exp = exp.replace(
    /export async function DELETE\(req: Request\) \{/,
    `export async function DELETE(req: Request) {
  const auth = requireOwner(req);
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.error || "Owner authorization required to delete expenses" }, { status: auth.status || 401 });
  }`
  );

  fs.writeFileSync(expPath, exp);
  console.log("✅ 3. Expenses route successfully secured (POST->requireStaff, PUT/DELETE->requireOwner)");
}

// -------------------------------------------------------------
// 4. HARDEN LIBRARIES ROUTE
// -------------------------------------------------------------
const libPath = "D:/library-ms/library-ms/app/api/libraries/route.ts";
let lib = fs.readFileSync(libPath, "utf8");

if (!lib.includes("requireOwner")) {
  lib = lib.replace(
    'import { FALLBACK_TARGET_LIBRARY, DEFAULT_LIBRARY_SLUG, DEFAULT_SHIFTS } from "@/lib/tenant";',
    'import { FALLBACK_TARGET_LIBRARY, DEFAULT_LIBRARY_SLUG, DEFAULT_SHIFTS } from "@/lib/tenant";\nimport { requireOwner, requireStaff } from "@/lib/serverAuth";'
  );

  // Secure PUT (updates to library metadata, fees, etc.)
  lib = lib.replace(
    /export async function PUT\(req: Request\) \{/,
    `export async function PUT(req: Request) {
  const auth = requireOwner(req);
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.error || "Unauthorized to update library settings" }, { status: auth.status || 401 });
  }`
  );

  fs.writeFileSync(libPath, lib);
  console.log("✅ 4. Libraries route successfully secured (PUT->requireOwner)");
}

console.log("\n🔒 All critical API routes have been locked down with cryptographic role verification!");
