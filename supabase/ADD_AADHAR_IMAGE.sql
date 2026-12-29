-- Add optional Aadhaar card image column to members and admission_requests
ALTER TABLE members ADD COLUMN IF NOT EXISTS aadhar_image TEXT;
ALTER TABLE admission_requests ADD COLUMN IF NOT EXISTS aadhar_image TEXT;
