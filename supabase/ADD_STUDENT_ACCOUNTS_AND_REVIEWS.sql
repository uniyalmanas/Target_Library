-- Student Accounts (Google Sign-In + Optional Phone/PIN) & Verified Student Reviews
-- Safe, idempotent migration. Run once in Supabase SQL Editor.

-- 1. Extend members table for student authentication (nullable, non-breaking)
ALTER TABLE public.members
  ADD COLUMN IF NOT EXISTS email TEXT,
  ADD COLUMN IF NOT EXISTS student_pin_hash TEXT,
  ADD COLUMN IF NOT EXISTS student_pin_updated_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS last_student_login_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_members_library_email_lower
  ON public.members (library_id, lower(email))
  WHERE email IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_members_library_phone
  ON public.members (library_id, phone)
  WHERE phone IS NOT NULL;

-- 2. Verified Student Reviews table (1 editable review per enrolled student per library)
CREATE TABLE IF NOT EXISTS public.library_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  library_id UUID NOT NULL REFERENCES public.libraries(id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL,
  rating SMALLINT NOT NULL CHECK (rating >= 1 AND rating <= 5),
  title TEXT CHECK (title IS NULL OR char_length(title) <= 80),
  comment TEXT NOT NULL CHECK (char_length(comment) >= 10 AND char_length(comment) <= 800),
  display_name TEXT NOT NULL CHECK (char_length(display_name) >= 1 AND char_length(display_name) <= 50),
  exam_tag TEXT CHECK (exam_tag IS NULL OR char_length(exam_tag) <= 40),
  owner_reply TEXT CHECK (owner_reply IS NULL OR char_length(owner_reply) <= 600),
  owner_replied_at TIMESTAMPTZ,
  is_verified BOOLEAN NOT NULL DEFAULT true,
  is_hidden BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT library_reviews_unique_student UNIQUE (library_id, student_id)
);

CREATE INDEX IF NOT EXISTS idx_library_reviews_public
  ON public.library_reviews (library_id, is_hidden, created_at DESC);

-- 3. Row-Level Security: only non-hidden reviews are publicly readable; all writes via server API
ALTER TABLE public.library_reviews ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'library_reviews'
      AND policyname = 'Public can read visible library reviews'
  ) THEN
    CREATE POLICY "Public can read visible library reviews"
      ON public.library_reviews
      FOR SELECT
      USING (is_hidden = false);
  END IF;
END $$;
