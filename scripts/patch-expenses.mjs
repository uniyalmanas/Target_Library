import fs from "fs";

const p = "D:/library-ms/library-ms/app/api/expenses/route.ts";
let content = fs.readFileSync(p, "utf8");

if (!content.includes("requireStaff")) {
  content = content.replace(
    'import { getTodayIST } from "@/lib/dates";',
    'import { getTodayIST } from "@/lib/dates";\nimport { requireStaff, requireOwner } from "@/lib/serverAuth";'
  );

  content = content.replace(
    "export async function POST(req: Request) {",
    `export async function POST(req: Request) {
  const auth = requireStaff(req);
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.error || "Staff authorization required" }, { status: auth.status || 401 });
  }`
  );

  content = content.replace(
    "export async function PUT(req: Request) {",
    `export async function PUT(req: Request) {
  const auth = requireOwner(req);
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.error || "Owner authorization required to edit expenses" }, { status: auth.status || 401 });
  }`
  );

  content = content.replace(
    "export async function DELETE(req: Request) {",
    `export async function DELETE(req: Request) {
  const auth = requireOwner(req);
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.error || "Owner authorization required to delete expenses" }, { status: auth.status || 401 });
  }`
  );

  fs.writeFileSync(p, content);
  console.log("✅ expenses/route.ts updated successfully");
} else {
  console.log("Already updated");
}
