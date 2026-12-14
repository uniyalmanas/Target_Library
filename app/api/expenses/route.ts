import { getTodayIST } from "@/lib/dates";
import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { getLibraryBySlug, resolveLibraryId, DEFAULT_LIBRARY_ID, isDemoSlug } from "@/lib/tenant";
import { getDemoExpenses } from "@/lib/demoData";
import {
  getPersistentExpenses,
  addPersistentExpense,
  updatePersistentExpense,
  deletePersistentExpense,
} from "@/lib/localExpenses";
import { requireStaff, requireOwner } from "@/lib/serverAuth";

export const dynamic = "force-dynamic";
export const revalidate = 0;

// GET /api/expenses?slug=target-library&month=2026-09
export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const slug = searchParams.get("slug") || "target-library";
    const month = searchParams.get("month"); // YYYY-MM
    const category = searchParams.get("category");

    if (isDemoSlug(slug)) {
      return NextResponse.json(getDemoExpenses(), {
        headers: { "Cache-Control": "no-store, max-age=0, must-revalidate" },
      });
    }

    const auth = requireStaff(req, slug);
    if (!auth.authorized) {
      return NextResponse.json({ error: auth.error || "Owner authorization required to view expenses." }, { status: auth.status || 401 });
    }

    let libraryId: string;
    try {
      libraryId = await resolveLibraryId(slug, auth.session);
    } catch {
      return NextResponse.json({ error: "Library not found" }, { status: 404 });
    }

    // Build Gross Collections query so it can run in parallel with expenses fetch
    let receiptsQuery = supabase
      .from("receipts")
      .select("amount_paid, payment_mode, start_date, is_vacated")
      .eq("library_id", libraryId);

    if (month && month !== "all") {
      const startOfMonth = `${month}-01`;
      const [year, m] = month.split("-").map(Number);
      const lastDay = new Date(year, m, 0).getDate();
      const endOfMonth = `${month}-${String(lastDay).padStart(2, "0")}`;

      receiptsQuery = receiptsQuery
        .gte("start_date", startOfMonth)
        .lte("start_date", endOfMonth);
    }

    // Run expenses and gross collections queries in parallel
    const [allExpenses, receiptsRes] = await Promise.all([
      getPersistentExpenses(slug, libraryId),
      receiptsQuery,
    ]);
    const { data: receiptsData, error: receiptsError } = receiptsRes;

    // Filter by category
    let expenses = allExpenses;
    if (category && category !== "all") {
      expenses = expenses.filter((e) => e.category === category);
    }

    // Filter by month
    if (month && month !== "all") {
      expenses = expenses.filter((e) => e.expense_date?.startsWith(month));
    }

    // Calculate totals
    const total_expenses = expenses.reduce((sum, e) => sum + Number(e.amount || 0), 0);

    const by_category: Record<string, number> = {
      electricity: 0,
      rent: 0,
      wifi: 0,
      water_tea: 0,
      staff_salary: 0,
      maintenance: 0,
      misc: 0,
    };
    for (const e of expenses) {
      const cat = e.category || "misc";
      by_category[cat] = (by_category[cat] || 0) + Number(e.amount || 0);
    }

    let gross_collections = 0;
    let cash_collections = 0;
    let online_collections = 0;

    if (!receiptsError && receiptsData) {
      for (const r of receiptsData) {
        const amt = Number(r.amount_paid || 0);
        gross_collections += amt;
        if (r.payment_mode === "cash") {
          cash_collections += amt;
        } else {
          online_collections += amt;
        }
      }
    }

    const net_profit = gross_collections - total_expenses;
    const profit_margin =
      gross_collections > 0
        ? ((net_profit / gross_collections) * 100).toFixed(1)
        : "0.0";

    return NextResponse.json(
      {
        expenses,
        summary: {
          gross_collections,
          cash_collections,
          online_collections,
          total_expenses,
          net_profit,
          profit_margin,
          by_category,
          count: expenses.length,
        },
      },
      {
        headers: { "Cache-Control": "no-store, max-age=0, must-revalidate" },
      }
    );
  } catch (error: any) {
    console.error("GET /api/expenses error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to load expenses" },
      { status: 500 }
    );
  }
}

// POST /api/expenses (Requires Staff or Owner auth)
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const {
      title,
      category = "misc",
      amount,
      payment_mode = "cash",
      expense_date,
      notes,
      slug = "target-library",
    } = body;

    const auth = requireStaff(req, slug);
    if (!auth.authorized) {
      return NextResponse.json({ error: auth.error || "Staff authorization required" }, { status: auth.status || 401 });
    }

    if (!title || !title.trim()) {
      return NextResponse.json(
        { error: "Expense title is required" },
        { status: 400 }
      );
    }

    const numAmount = Number(amount);
    if (isNaN(numAmount) || numAmount <= 0) {
      return NextResponse.json(
        { error: "Please enter a valid expense amount" },
        { status: 400 }
      );
    }

    if (isDemoSlug(slug)) {
      return NextResponse.json({
        success: true,
        expense: {
          id: `exp-demo-${Date.now()}`,
          library_id: "demo",
          title: title.trim(),
          category,
          amount: numAmount,
          payment_mode,
          expense_date: expense_date || getTodayIST(),
          notes: notes || "",
          created_at: new Date().toISOString(),
        },
      });
    }

    let libraryId = DEFAULT_LIBRARY_ID;
    if (slug) {
      try {
        const lib = await getLibraryBySlug(slug);
        libraryId = lib.id;
      } catch {
        // fallback
      }
    }

    const date = expense_date || getTodayIST();

    const newExpense = await addPersistentExpense(slug, libraryId, {
      library_id: libraryId,
      title: title.trim(),
      category,
      amount: numAmount,
      payment_mode,
      expense_date: date,
      notes: notes ? notes.trim() : null,
    });

    return NextResponse.json({ success: true, expense: newExpense });
  } catch (error: any) {
    console.error("POST /api/expenses error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to record expense" },
      { status: 500 }
    );
  }
}

// PUT /api/expenses (Owner-only: Edit an existing expense)
export async function PUT(req: Request) {
  try {
    const body = await req.json();
    const {
      id,
      title,
      category = "misc",
      amount,
      payment_mode = "cash",
      expense_date,
      notes,
      slug = "target-library",
    } = body;

    const auth = requireStaff(req, slug);
    if (!auth.authorized) {
      return NextResponse.json({ error: auth.error || "Staff or owner authorization required to edit expenses" }, { status: auth.status || 401 });
    }

    if (!id) {
      return NextResponse.json({ error: "Missing expense ID" }, { status: 400 });
    }

    if (!title || !title.trim()) {
      return NextResponse.json({ error: "Expense title is required" }, { status: 400 });
    }

    const numAmount = Number(amount);
    if (isNaN(numAmount) || numAmount <= 0) {
      return NextResponse.json({ error: "Please enter a valid expense amount" }, { status: 400 });
    }

    if (isDemoSlug(slug)) {
      return NextResponse.json({
        success: true,
        expense: {
          id,
          library_id: "demo",
          title: title.trim(),
          category,
          amount: numAmount,
          payment_mode,
          expense_date: expense_date || getTodayIST(),
          notes: notes || "",
        },
      });
    }

    let libraryId = DEFAULT_LIBRARY_ID;
    if (slug) {
      try {
        const lib = await getLibraryBySlug(slug);
        libraryId = lib.id;
      } catch {
        // fallback
      }
    }

    const updated = await updatePersistentExpense(slug, libraryId, id, {
      title: title.trim(),
      category,
      amount: numAmount,
      payment_mode,
      expense_date: expense_date || getTodayIST(),
      notes: notes ? notes.trim() : null,
    });

    return NextResponse.json({ success: true, expense: updated });
  } catch (error: any) {
    console.error("PUT /api/expenses error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to update expense" },
      { status: 500 }
    );
  }
}

// DELETE /api/expenses?id=...&slug=... (Owner-only: Delete an expense)
export async function DELETE(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    const slug = searchParams.get("slug") || "target-library";

    const auth = requireStaff(req, slug);
    if (!auth.authorized) {
      return NextResponse.json({ error: auth.error || "Staff or owner authorization required to delete expenses" }, { status: auth.status || 401 });
    }

    if (!id) {
      return NextResponse.json({ error: "Missing expense id" }, { status: 400 });
    }

    if (isDemoSlug(slug)) {
      return NextResponse.json({ success: true, simulated: true });
    }

    let libraryId = DEFAULT_LIBRARY_ID;
    if (slug) {
      try {
        const lib = await getLibraryBySlug(slug);
        libraryId = lib.id;
      } catch {
        // fallback
      }
    }

    const deleted = await deletePersistentExpense(slug, libraryId, id);

    return NextResponse.json({ success: true, deleted });
  } catch (error: any) {
    console.error("DELETE /api/expenses error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to delete expense" },
      { status: 500 }
    );
  }
}
