-- PREPARED (DO NOT APPLY BLINDLY)
-- Purpose: detect overlapping active seat assignments before adding a DB constraint.
-- This script is READ-ONLY. It does not modify data.

-- Active overlap definition matches app behavior:
-- same library, same seat, same shift, date ranges overlap, not vacated/cancelled.
with active_receipts as (
  select
    receipt_no,
    library_id,
    seat_id,
    shift_type,
    start_date,
    end_date,
    coalesce(is_vacated, false) as is_vacated,
    coalesce(is_cancelled, false) as is_cancelled
  from receipts
  where seat_id is not null
    and start_date is not null
    and end_date is not null
    and coalesce(is_vacated, false) = false
    and coalesce(is_cancelled, false) = false
)
select
  a.library_id,
  a.seat_id,
  a.shift_type,
  a.receipt_no as receipt_a,
  a.start_date as start_a,
  a.end_date as end_a,
  b.receipt_no as receipt_b,
  b.start_date as start_b,
  b.end_date as end_b
from active_receipts a
join active_receipts b
  on a.library_id = b.library_id
 and a.seat_id = b.seat_id
 and coalesce(a.shift_type, '') = coalesce(b.shift_type, '')
 and a.receipt_no < b.receipt_no
 and a.start_date <= b.end_date
 and b.start_date <= a.end_date
order by a.library_id, a.seat_id, a.start_date;

-- If the query above returns zero rows, you can consider adding a hard guard.
-- DO NOT run the block below until overlaps are resolved and you have a backup.
--
-- BEGIN;
-- CREATE EXTENSION IF NOT EXISTS btree_gist;
-- ALTER TABLE receipts
--   ADD CONSTRAINT receipts_no_overlap_active
--   EXCLUDE USING gist (
--     library_id WITH =,
--     seat_id WITH =,
--     coalesce(shift_type, '') WITH =,
--     daterange(start_date, end_date, '[]') WITH &&
--   )
--   WHERE (seat_id IS NOT NULL AND coalesce(is_vacated, false) = false AND coalesce(is_cancelled, false) = false);
-- COMMIT;
--
-- NOTE: validate column names/types against the live schema first.
-- NOTE: this enforces seat+shift overlap only; full-day/half-day semantic
-- conflicts may still require application-level checks.
