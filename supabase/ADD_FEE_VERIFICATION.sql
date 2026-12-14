-- Additive, non-destructive migration for Daily Fees -> Fee Verification tab.
-- Safe to run on live production databases (idempotent).

ALTER TABLE public.receipts
  ADD COLUMN IF NOT EXISTS verification_status TEXT NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS verified_by TEXT,
  ADD COLUMN IF NOT EXISTS verification_note TEXT;

CREATE INDEX IF NOT EXISTS idx_receipts_verification_status
  ON public.receipts (library_id, verification_status);
