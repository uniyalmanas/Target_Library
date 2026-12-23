import { supabase } from "./supabase";

/**
 * Inserts a row into a table with an auto-increment primary key column,
 * automatically recovering if the PostgreSQL sequence fell behind MAX(pk).
 */
export async function insertWithSequenceRecovery<T = Record<string, unknown>>(
  table: "receipts" | "members",
  pkColumn: "receipt_no" | "student_id",
  payload: Record<string, unknown>,
  selectCols = "*"
): Promise<{ data: T | null; error: { code?: string; message?: string } | null }> {
  let res = await supabase
    .from(table)
    .insert(payload)
    .select(selectCols)
    .single();

  if (
    res.error &&
    (res.error.code === "23505" || res.error.message?.includes(`${table}_pkey`))
  ) {
    for (let attempt = 0; attempt < 3; attempt++) {
      let maxQuery = supabase
        .from(table)
        .select(pkColumn);
      if (payload.library_id) {
        maxQuery = maxQuery.eq("library_id", payload.library_id);
      }
      const { data: maxRow } = await maxQuery
        .order(pkColumn, { ascending: false })
        .limit(1)
        .maybeSingle();

      const nextId = (Number((maxRow as Record<string, unknown> | null)?.[pkColumn]) || 0) + 1 + attempt;
      const retry = await supabase
        .from(table)
        .insert({ ...payload, [pkColumn]: nextId })
        .select(selectCols)
        .single();

      res = retry;
      if (!res.error) break;
      if (res.error.code !== "23505" && !res.error.message?.includes(`${table}_pkey`)) {
        break;
      }
    }
  }

  return { data: res.data as T | null, error: res.error };
}
