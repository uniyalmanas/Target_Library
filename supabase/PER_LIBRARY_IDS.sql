-- ==============================================================================
-- PER-LIBRARY INDEPENDENT IDs (student_id & receipt_no)
-- Each library gets its own independent #1, #2, #3... for both student_id
-- and receipt_no, with zero cross-library collisions.
-- Existing IDs in all existing libraries remain 100% unchanged.
--
-- Run in Supabase SQL Editor:
-- https://supabase.com/dashboard/project/yokxobybxdhmqijnipyx/sql
-- ==============================================================================

-- 1. Temporarily drop FKs on receipts referencing members so we can rebuild members_pkey
ALTER TABLE IF EXISTS receipts DROP CONSTRAINT IF EXISTS receipts_student_id_fkey;
ALTER TABLE IF EXISTS receipts DROP CONSTRAINT IF EXISTS receipts_same_library_member_fk;

-- 2. Switch members primary key to (library_id, student_id)
ALTER TABLE IF EXISTS members DROP CONSTRAINT IF EXISTS members_pkey;
ALTER TABLE IF EXISTS members DROP CONSTRAINT IF EXISTS members_library_student_unique;
ALTER TABLE IF EXISTS members ADD CONSTRAINT members_pkey PRIMARY KEY (library_id, student_id);

-- Drop global sequence default so the per-library trigger assigns MAX(student_id) + 1
ALTER TABLE IF EXISTS members ALTER COLUMN student_id DROP DEFAULT;

CREATE OR REPLACE FUNCTION assign_per_library_student_id()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.student_id IS NULL THEN
    PERFORM pg_advisory_xact_lock(hashtext('members:' || NEW.library_id::text));
    SELECT COALESCE(MAX(student_id), 0) + 1
    INTO NEW.student_id
    FROM members
    WHERE library_id = NEW.library_id;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_members_per_library_id ON members;
CREATE TRIGGER trg_members_per_library_id
  BEFORE INSERT ON members
  FOR EACH ROW
  EXECUTE FUNCTION assign_per_library_student_id();

-- 3. Switch receipts primary key to (library_id, receipt_no)
ALTER TABLE IF EXISTS receipts DROP CONSTRAINT IF EXISTS receipts_pkey CASCADE;
ALTER TABLE IF EXISTS receipts ADD CONSTRAINT receipts_pkey PRIMARY KEY (library_id, receipt_no);

-- Drop global sequence default so the per-library trigger assigns MAX(receipt_no) + 1
ALTER TABLE IF EXISTS receipts ALTER COLUMN receipt_no DROP DEFAULT;

CREATE OR REPLACE FUNCTION assign_per_library_receipt_no()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.receipt_no IS NULL THEN
    PERFORM pg_advisory_xact_lock(hashtext('receipts:' || NEW.library_id::text));
    SELECT COALESCE(MAX(receipt_no), 0) + 1
    INTO NEW.receipt_no
    FROM receipts
    WHERE library_id = NEW.library_id;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_receipts_per_library_no ON receipts;
CREATE TRIGGER trg_receipts_per_library_no
  BEFORE INSERT ON receipts
  FOR EACH ROW
  EXECUTE FUNCTION assign_per_library_receipt_no();

-- 4. Re-ensure composite FK receipts -> members(library_id, student_id) exists
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'receipts_same_library_member_fk') THEN
    ALTER TABLE receipts
      ADD CONSTRAINT receipts_same_library_member_fk
      FOREIGN KEY (library_id, student_id)
      REFERENCES members (library_id, student_id)
      ON DELETE CASCADE;
  END IF;
END $$;
