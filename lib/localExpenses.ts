import { supabase } from "@/lib/supabase";
import crypto from "crypto";

export interface StoredExpense {
  id: string;
  library_id: string;
  title: string;
  category: string;
  amount: number;
  payment_mode: string;
  expense_date: string;
  notes?: string | null;
  created_at: string;
}

// In-memory cache to guarantee ultra-fast response and zero file-system dependencies in serverless
const memoryCache: Record<string, StoredExpense[]> = {};

export function getSysSlug(slug: string = "target-library"): string {
  return `sys-expenses-${slug}`;
}

function normalizeExpense(row: any, fallbackLibraryId: string): StoredExpense {
  return {
    id: String(row.id),
    library_id: row.library_id || fallbackLibraryId,
    title: row.title || "Expense",
    category: row.category || "misc",
    amount: Number(row.amount || 0),
    payment_mode: row.payment_mode || "cash",
    expense_date: row.expense_date || row.date || row.created_at?.split("T")[0] || new Date().toISOString().split("T")[0],
    notes: row.notes || null,
    created_at: row.created_at || new Date().toISOString(),
  };
}

/**
 * Fetch persistent expenses for a given slug.
 * Checks:
 * 1. Native `expenses` table in Supabase.
 * 2. Cloud-backed Supabase system record `sys-expenses-${slug}`.
 * 3. In-memory cache.
 */
export async function getPersistentExpenses(slug: string = "target-library", libraryId: string = "00000000-0000-0000-0000-000000000001"): Promise<StoredExpense[]> {
  // 1. Try native Supabase expenses table
  try {
    const query = supabase
      .from("expenses")
      .select("*")
      .eq("library_id", libraryId)
      .order("created_at", { ascending: false });

    const { data, error } = await query;

    if (!error && data && data.length > 0) {
      const normalized = data
        .filter((r) => r.title && !r.title.startsWith("[DELETED]") && Number(r.amount) > 0)
        .map((r) => normalizeExpense(r, libraryId));

      memoryCache[slug] = normalized;
      return normalized;
    }
  } catch (err) {
    console.warn("Notice: native expenses query warning:", err);
  }

  // 2. Query cloud-backed Supabase system record fallback
  const sysSlug = getSysSlug(slug);
  try {
    const { data, error } = await supabase
      .from("libraries")
      .select("address")
      .eq("slug", sysSlug)
      .maybeSingle();

    if (!error && data && data.address) {
      const parsed = JSON.parse(data.address);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const normalized = parsed.map((r) => normalizeExpense(r, libraryId));
        memoryCache[slug] = normalized;
        return normalized;
      }
    }
  } catch (err) {
    console.warn("Notice: cloud expenses query returned fallback:", err);
  }

  // 3. Fallback to memory cache if present
  if (memoryCache[slug]) {
    return memoryCache[slug];
  }

  return [];
}

/**
 * Save new expense persistently to Supabase cloud
 */
export async function addPersistentExpense(
  slug: string = "target-library",
  libraryId: string,
  item: Omit<StoredExpense, "id" | "created_at">
): Promise<StoredExpense> {
  const expenseUuid = crypto.randomUUID();
  const dateStr = item.expense_date || new Date().toISOString().split("T")[0];

  const newRecord: StoredExpense = {
    ...item,
    id: expenseUuid,
    library_id: libraryId,
    expense_date: dateStr,
    created_at: new Date().toISOString(),
  };

  // 1. Try native Supabase expenses table
  try {
    const payload: Record<string, unknown> = {
      id: expenseUuid,
      library_id: libraryId,
      title: item.title,
      category: item.category || "misc",
      amount: Number(item.amount || 0),
      payment_mode: item.payment_mode || "cash",
      expense_date: dateStr,
      notes: item.notes ?? null,
      created_at: new Date().toISOString(),
    };

    const { data, error } = await supabase
      .from("expenses")
      .insert(payload)
      .select()
      .single();

    if (!error && data) {
      const saved = normalizeExpense(data, libraryId);
      const current = memoryCache[slug] || [];
      memoryCache[slug] = [saved, ...current.filter((e) => e.id !== saved.id)];
      return saved;
    }
  } catch (nativeErr) {
    console.warn("Notice: native expense insert warning:", nativeErr);
  }

  // 2. Save into cloud-backed fallback
  const current = await getPersistentExpenses(slug, libraryId);
  const updated = [newRecord, ...current.filter((e) => e.id !== newRecord.id)];
  memoryCache[slug] = updated;

  try {
    const sysSlug = getSysSlug(slug);
    await supabase
      .from("libraries")
      .upsert(
        {
          slug: sysSlug,
          name: `System Expenses Store for ${slug}`,
          address: JSON.stringify(updated),
          city: "Dehradun",
          monthly_fee: 0,
          subscription_status: "active",
          updated_at: new Date().toISOString(),
        },
        { onConflict: "slug" }
      );
  } catch (err) {
    console.error("Failed to upsert cloud expense fallback:", err);
  }

  return newRecord;
}

/**
 * Update an existing expense persistently
 */
export async function updatePersistentExpense(
  slug: string = "target-library",
  libraryId: string,
  id: string,
  updates: Partial<Omit<StoredExpense, "id" | "created_at" | "library_id">>
): Promise<StoredExpense | null> {
  const current = await getPersistentExpenses(slug, libraryId);
  const existing = current.find((e) => e.id === id);
  if (!existing) return null;

  const merged: StoredExpense = { ...existing, ...updates };

  // 1. Try native Supabase expenses table
  try {
    const updatePayload: Record<string, unknown> = {};
    if (updates.title !== undefined) updatePayload.title = updates.title;
    if (updates.category !== undefined) updatePayload.category = updates.category;
    if (updates.amount !== undefined) updatePayload.amount = Number(updates.amount);
    if (updates.payment_mode !== undefined) updatePayload.payment_mode = updates.payment_mode;
    if (updates.expense_date !== undefined) updatePayload.expense_date = updates.expense_date;
    if (updates.notes !== undefined) updatePayload.notes = updates.notes;

    const { data, error } = await supabase
      .from("expenses")
      .update(updatePayload)
      .eq("id", id)
      .eq("library_id", libraryId)
      .select()
      .maybeSingle();

    if (!error && data) {
      const updatedItem = normalizeExpense(data, libraryId);
      memoryCache[slug] = current.map((e) => (e.id === id ? updatedItem : e));
      return updatedItem;
    }
  } catch {
    // Native fallback
  }

  // 2. Update cloud-backed record
  const updatedList = current.map((e) => (e.id === id ? merged : e));
  memoryCache[slug] = updatedList;

  try {
    const sysSlug = getSysSlug(slug);
    await supabase
      .from("libraries")
      .upsert(
        {
          slug: sysSlug,
          name: `System Expenses Store for ${slug}`,
          address: JSON.stringify(updatedList),
          city: "Dehradun",
          monthly_fee: 0,
          subscription_status: "active",
          updated_at: new Date().toISOString(),
        },
        { onConflict: "slug" }
      );
  } catch (err) {
    console.error("Failed to update cloud expense fallback:", err);
  }

  return merged;
}

/**
 * Delete an expense persistently from cloud database
 */
export async function deletePersistentExpense(
  slug: string = "target-library",
  libraryId: string,
  id: string
): Promise<boolean> {
  // Update in-memory cache immediately
  const current = await getPersistentExpenses(slug, libraryId);
  const filtered = current.filter((e) => e.id !== id);
  memoryCache[slug] = filtered;

  // 1. Native table soft-delete / update amount to 0
  try {
    await supabase
      .from("expenses")
      .update({
        title: `[DELETED] ${id}`,
        amount: 0,
      })
      .eq("id", id)
      .eq("library_id", libraryId);
  } catch {
    // ignore
  }

  // 2. Remove from cloud-backed fallback record
  try {
    const sysSlug = getSysSlug(slug);
    await supabase
      .from("libraries")
      .upsert(
        {
          slug: sysSlug,
          name: `System Expenses Store for ${slug}`,
          address: JSON.stringify(filtered),
          city: "Dehradun",
          monthly_fee: 0,
          subscription_status: "active",
          updated_at: new Date().toISOString(),
        },
        { onConflict: "slug" }
      );
  } catch (err) {
    console.error("Failed to delete cloud expense:", err);
  }

  return true;
}

// Backward-compatible sync aliases for legacy imports
export function getLocalExpenses(libraryId: string): StoredExpense[] {
  return memoryCache["target-library"] || [];
}

export function addLocalExpense(item: Omit<StoredExpense, "id" | "created_at">): StoredExpense {
  const newRecord: StoredExpense = {
    ...item,
    id: `exp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    created_at: new Date().toISOString(),
  };
  const list = memoryCache["target-library"] || [];
  memoryCache["target-library"] = [newRecord, ...list];
  return newRecord;
}

export function deleteLocalExpense(id: string): boolean {
  const list = memoryCache["target-library"] || [];
  memoryCache["target-library"] = list.filter((e) => e.id !== id);
  return true;
}
