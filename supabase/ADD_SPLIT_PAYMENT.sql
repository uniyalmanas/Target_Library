-- Add optional split payment columns (cash_amount and online_amount) to receipts
ALTER TABLE receipts ADD COLUMN IF NOT EXISTS cash_amount NUMERIC;
ALTER TABLE receipts ADD COLUMN IF NOT EXISTS online_amount NUMERIC;
