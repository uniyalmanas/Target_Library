-- PREPARED (DO NOT APPLY BLINDLY)
-- Purpose: align the live expenses schema with the application contract.
-- Review each statement; run only the missing pieces after a backup.

-- Expected app columns (see app/api/expenses/route.ts and lib/localExpenses.ts):
-- id uuid pk, library_id uuid/text (matches live schema), title text, category text,
-- amount numeric, payment_mode text, expense_date date, notes text, created_at timestamptz.

-- 1) Create table if it does not exist (matches supabase/expenses.sql)
CREATE TABLE IF NOT EXISTS expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  library_id UUID NOT NULL REFERENCES libraries(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'misc',
  amount NUMERIC(10, 2) NOT NULL,
  payment_mode TEXT NOT NULL DEFAULT 'cash',
  expense_date DATE NOT NULL DEFAULT CURRENT_DATE,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2) Add missing columns safely (no-ops when already present)
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS title TEXT;
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS category TEXT DEFAULT 'misc';
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS amount NUMERIC(10, 2);
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS payment_mode TEXT DEFAULT 'cash';
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS expense_date DATE DEFAULT CURRENT_DATE;
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS notes TEXT;
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();

-- 3) Helpful index
CREATE INDEX IF NOT EXISTS idx_expenses_library_date ON expenses(library_id, expense_date);

-- 4) Verification (read-only)
select column_name, data_type, is_nullable, column_default
from information_schema.columns
where table_schema = 'public' and table_name = 'expenses'
order by ordinal_position;
