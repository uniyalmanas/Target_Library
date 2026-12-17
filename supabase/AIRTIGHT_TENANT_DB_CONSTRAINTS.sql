-- ==============================================================================
-- AIRTIGHT DATABASE-LEVEL TENANT ISOLATION
-- Makes cross-library data links physically impossible in PostgreSQL itself
-- and blocks direct anon/public table access via RLS.
--
-- Run in Supabase SQL Editor:
-- https://supabase.com/dashboard/project/yokxobybxdhmqijnipyx/sql
-- ==============================================================================

-- 1. Enforce NOT NULL on library_id across all tenant-scoped tables
ALTER TABLE IF EXISTS members          ALTER COLUMN library_id SET NOT NULL;
ALTER TABLE IF EXISTS receipts         ALTER COLUMN library_id SET NOT NULL;
ALTER TABLE IF EXISTS seats            ALTER COLUMN library_id SET NOT NULL;
ALTER TABLE IF EXISTS expenses         ALTER COLUMN library_id SET NOT NULL;
ALTER TABLE IF EXISTS library_notes    ALTER COLUMN library_id SET NOT NULL;
ALTER TABLE IF EXISTS library_settings ALTER COLUMN library_id SET NOT NULL;
ALTER TABLE IF EXISTS library_users    ALTER COLUMN library_id SET NOT NULL;

-- 2. Add composite UNIQUE keys (library_id, id) so FKs can enforce same-tenant matching
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'members_library_student_unique') THEN
    ALTER TABLE members ADD CONSTRAINT members_library_student_unique UNIQUE (library_id, student_id);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'seats_library_seat_id_unique') THEN
    ALTER TABLE seats ADD CONSTRAINT seats_library_seat_id_unique UNIQUE (library_id, seat_id);
  END IF;
END $$;

-- 3. Composite Foreign Keys on receipts: PostgreSQL will REJECT any receipt
--    whose student_id or seat_id belongs to a different library_id.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'receipts_same_library_member_fk') THEN
    ALTER TABLE receipts
      ADD CONSTRAINT receipts_same_library_member_fk
      FOREIGN KEY (library_id, student_id)
      REFERENCES members (library_id, student_id)
      ON DELETE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'receipts_same_library_seat_fk') THEN
    ALTER TABLE receipts
      ADD CONSTRAINT receipts_same_library_seat_fk
      FOREIGN KEY (library_id, seat_id)
      REFERENCES seats (library_id, seat_id);
  END IF;
END $$;

ALTER TABLE IF EXISTS receipts DROP CONSTRAINT IF EXISTS receipts_seat_id_fkey;

-- 4. Lock down operational tables with RLS (only server-side service_role can access)
--    Prevents any direct browser/anon queries using the public publishable key.
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'members', 'receipts', 'seats', 'expenses',
    'library_notes', 'admission_requests',
    'library_settings', 'library_users'
  ]
  LOOP
    EXECUTE format('ALTER TABLE IF EXISTS %I ENABLE ROW LEVEL SECURITY;', t);
    EXECUTE format('REVOKE ALL ON TABLE %I FROM anon, authenticated;', t);
  END LOOP;
END $$;
