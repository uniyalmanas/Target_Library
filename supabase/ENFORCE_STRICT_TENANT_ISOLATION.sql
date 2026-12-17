-- ==============================================================================
-- ENFORCE STRICT MULTI-TENANT ISOLATION (SEATS & EXPENSES)
-- Run this once in the Supabase SQL Editor:
-- https://supabase.com/dashboard/project/yokxobybxdhmqijnipyx/sql
-- ==============================================================================

-- 1. Replace global UNIQUE(seat_number) with per-library UNIQUE(library_id, seat_number)
ALTER TABLE IF EXISTS seats DROP CONSTRAINT IF EXISTS seats_seat_number_key;
ALTER TABLE IF EXISTS seats DROP CONSTRAINT IF EXISTS seats_seat_number_check;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'seats_library_seat_unique'
  ) THEN
    ALTER TABLE seats ADD CONSTRAINT seats_library_seat_unique UNIQUE (library_id, seat_number);
  END IF;
END $$;

-- 2. Seed isolated seats for every library that has settings or receipts (e.g. students-library)
DO $$
DECLARE
  lib RECORD;
  max_seat INT;
  s_num INT;
BEGIN
  FOR lib IN
    SELECT l.id AS library_id, COALESCE(ls.total_seats, 297) AS total_seats
    FROM libraries l
    LEFT JOIN library_settings ls ON ls.library_id = l.id
    WHERE l.slug NOT LIKE 'sys-expenses-%'
  LOOP
    max_seat := GREATEST(lib.total_seats, 1);
    FOR s_num IN 1..max_seat LOOP
      INSERT INTO seats (library_id, seat_number)
      VALUES (lib.library_id, s_num)
      ON CONFLICT (library_id, seat_number) DO NOTHING;
    END LOOP;
  END LOOP;
END $$;

-- 3. Re-link any receipts whose seat_id points to another library's seat row
--    to the matching seat_number row owned by that receipt's own library_id
UPDATE receipts r
SET seat_id = own_s.seat_id
FROM seats foreign_s, seats own_s
WHERE r.seat_id = foreign_s.seat_id
  AND foreign_s.library_id <> r.library_id
  AND own_s.library_id = r.library_id
  AND own_s.seat_number = foreign_s.seat_number;

-- 4. Ensure expenses has library_id and backfill legacy rows to Target Library
ALTER TABLE IF EXISTS expenses ADD COLUMN IF NOT EXISTS library_id UUID REFERENCES libraries(id);
UPDATE expenses
SET library_id = '00000000-0000-0000-0000-000000000001'
WHERE library_id IS NULL;
