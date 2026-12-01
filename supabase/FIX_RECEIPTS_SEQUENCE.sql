-- =========================================================================
--   RESYNC RECEIPTS & MEMBERS PRIMARY KEY SEQUENCES
--   Fixes: duplicate key value violates unique constraint "receipts_pkey" / "members_pkey"
--   Safe to run anytime in Supabase SQL Editor.
-- =========================================================================

SELECT setval(
  pg_get_serial_sequence('receipts', 'receipt_no'),
  COALESCE((SELECT MAX(receipt_no) FROM receipts), 1),
  true
);

SELECT setval(
  pg_get_serial_sequence('members', 'student_id'),
  COALESCE((SELECT MAX(student_id) FROM members), 1),
  true
);
