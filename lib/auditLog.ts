import { SupabaseClient } from "@supabase/supabase-js";
import { after } from "next/server";

export type AuditAction =
  | "RECEIPT_CREATED"
  | "RECEIPT_EDITED"
  | "RECEIPT_VACATED"
  | "RECEIPT_DELETED"
  | "MEMBER_ID_CHANGED"
  | "ADMISSION_APPROVED"
  | "ADMISSION_REJECTED"
  | "EXPENSE_CREATED"
  | "EXPENSE_UPDATED"
  | "EXPENSE_DELETED"
  | "STUDENT_PIN_RESET"
  | "STUDENT_EMAIL_UNLINKED"
  | "STUDENT_CLAIM_LINK_CREATED";

export interface AuditLogInput {
  libraryId: string;
  actorRole?: string;
  action: AuditAction;
  entityType: "receipt" | "member" | "admission" | "expense";
  entityId?: string | number | null;
  summary: string;
  beforeData?: Record<string, unknown> | null;
  afterData?: Record<string, unknown> | null;
}

/**
 * Append an immutable audit log entry. Never throws so primary operations
 * still succeed even if the audit_logs table hasn't been migrated yet.
 */
export async function logAuditEvent(
  supabase: SupabaseClient,
  input: AuditLogInput
): Promise<void> {
  const writeLog = async () => {
    try {
      await supabase.from("audit_logs").insert({
        library_id: input.libraryId,
        actor_role: input.actorRole || "staff",
        action: input.action,
        entity_type: input.entityType,
        entity_id: input.entityId !== undefined && input.entityId !== null ? String(input.entityId) : null,
        summary: input.summary,
        before_data: input.beforeData || null,
        after_data: input.afterData || null,
      });
    } catch {
      // Non-blocking fallback
    }
  };

  try {
    after(writeLog);
  } catch {
    // Fallback when called outside a Next.js request lifecycle (e.g., tests/scripts)
    await writeLog();
  }
}
