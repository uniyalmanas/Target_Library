-- =========================================================================
--   FEE VARIANCE TRACKING (LESS / MORE FEE RECORD)
--   Adds expected_amount and fee_note to receipts so librarians can track
--   partial/short payments (pending balance) and extra/advance payments.
-- =========================================================================

ALTER TABLE receipts ADD COLUMN IF NOT EXISTS expected_amount NUMERIC;
ALTER TABLE receipts ADD COLUMN IF NOT EXISTS fee_note TEXT;
