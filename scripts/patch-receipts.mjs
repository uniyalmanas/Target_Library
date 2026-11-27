import fs from "fs";

const p = "D:/library-ms/library-ms/app/api/receipts/route.ts";
let content = fs.readFileSync(p, "utf8");

// 1. Add import
if (!content.includes("requireStaff")) {
  content = content.replace(
    'import { doShiftsClash, getShiftDisplayLabel } from "@/lib/shifts";',
    'import { doShiftsClash, getShiftDisplayLabel } from "@/lib/shifts";\nimport { requireStaff, requireOwner } from "@/lib/serverAuth";'
  );
}

// 2. Secure POST
content = content.replace(
  `export async function POST(req: Request) {
  const body = await req.json();`,
  `export async function POST(req: Request) {
  const body = await req.json();
  const auth = requireStaff(req, body?.slug);
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.error || "Staff authorization required to issue receipts." }, { status: auth.status || 401 });
  }`
);

// 3. Secure PUT
content = content.replace(
  `    const ownerAuthHeader = req.headers.get("x-owner-auth");
    const correctOwnerPassword = process.env.NEXT_PUBLIC_OWNER_PASSWORD || "TargetOwner2026";
    if (ownerAuthHeader !== "true" && ownerAuthHeader !== correctOwnerPassword) {
      return NextResponse.json({ error: "Unauthorized. Owner passcode required to edit receipts." }, { status: 401 });
    }`,
  `    const auth = requireOwner(req);
    if (!auth.authorized) {
      return NextResponse.json({ error: auth.error || "Unauthorized. Owner passcode required to edit receipts." }, { status: auth.status || 401 });
    }`
);

// 4. Secure DELETE
content = content.replace(
  `    const ownerAuthHeader = req.headers.get("x-owner-auth");
    const correctOwnerPassword = process.env.NEXT_PUBLIC_OWNER_PASSWORD || "TargetOwner2026";
    if (ownerAuthHeader !== "true" && ownerAuthHeader !== correctOwnerPassword) {
      return NextResponse.json({ error: "Unauthorized. Owner passcode required to cancel/delete receipts." }, { status: 401 });
    }`,
  `    const auth = requireOwner(req);
    if (!auth.authorized) {
      return NextResponse.json({ error: auth.error || "Unauthorized. Owner passcode required to cancel/delete receipts." }, { status: auth.status || 401 });
    }`
);

fs.writeFileSync("D:/library-ms/scratch/receipts-route-patched.ts", content);
console.log("Patched receipts file created in scratch");
