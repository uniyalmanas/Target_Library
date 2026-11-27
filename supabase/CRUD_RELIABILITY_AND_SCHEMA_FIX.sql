-- =========================================================================
--   LIBRARYOS CRUD RELIABILITY AND SCHEMA FIX SCRIPT
--   Fixes schema drift, adds soft-deletion audit columns, optimizes indexes,
--   converts seats to true multi-tenant unique per library,
--   and adds sections_config for multi-floor / multi-hall zone splitting.
-- =========================================================================

-- 1. MULTI-TENANT SEATS FIX
-- Drops single-tenant seat_number constraint and enforces (library_id, seat_number)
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

-- 2. FIX EXPENSES TABLE SCHEMA
ALTER TABLE IF EXISTS expenses ADD COLUMN IF NOT EXISTS library_id UUID REFERENCES libraries(id) ON DELETE CASCADE;
ALTER TABLE IF EXISTS expenses ADD COLUMN IF NOT EXISTS expense_date DATE DEFAULT CURRENT_DATE;
ALTER TABLE IF EXISTS expenses ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

-- Backfill expense_date from legacy date column if present
DO $$ 
BEGIN 
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='expenses' AND column_name='date') THEN
    UPDATE expenses SET expense_date = date WHERE expense_date IS NULL AND date IS NOT NULL;
  END IF;
END $$;

-- 3. ADD SOFT-DELETE & AUDIT COLUMNS TO RECEIPTS
ALTER TABLE IF EXISTS receipts ADD COLUMN IF NOT EXISTS is_cancelled BOOLEAN DEFAULT false;
ALTER TABLE IF EXISTS receipts ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

-- 4. ADD SECTIONS / HALLS / FLOORS ZONE SPLITTING CONFIG TO LIBRARY_SETTINGS
ALTER TABLE IF EXISTS library_settings ADD COLUMN IF NOT EXISTS sections_config JSONB DEFAULT '[]'::jsonb;

-- 5. ENSURE STRICT COMPOSITE INDEXES FOR ZERO-LATENCY QUERIES
CREATE INDEX IF NOT EXISTS idx_receipts_tenant_active 
  ON receipts(library_id, seat_id, is_vacated, end_date);

CREATE INDEX IF NOT EXISTS idx_receipts_cancelled 
  ON receipts(library_id, is_cancelled);

CREATE INDEX IF NOT EXISTS idx_expenses_tenant_date 
  ON expenses(library_id, expense_date DESC);
