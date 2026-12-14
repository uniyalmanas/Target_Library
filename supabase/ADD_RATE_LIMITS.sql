-- Additive, non-destructive migration for serverless-safe shared rate limiting.
-- Safe to run on live production databases even if public.rate_limits already exists.

CREATE TABLE IF NOT EXISTS public.rate_limits (
  key TEXT PRIMARY KEY,
  count INTEGER NOT NULL DEFAULT 0,
  reset_at BIGINT NOT NULL DEFAULT 0,
  locked_until BIGINT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.rate_limits
  ADD COLUMN IF NOT EXISTS count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS reset_at BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS locked_until BIGINT,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE INDEX IF NOT EXISTS idx_rate_limits_reset_at ON public.rate_limits (reset_at);

ALTER TABLE public.rate_limits ENABLE ROW LEVEL SECURITY;

-- Only service_role (server-side API routes) should read/write rate_limits.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'rate_limits'
      AND policyname = 'Service role full access on rate_limits'
  ) THEN
    CREATE POLICY "Service role full access on rate_limits"
      ON public.rate_limits
      FOR ALL
      USING (auth.role() = 'service_role')
      WITH CHECK (auth.role() = 'service_role');
  END IF;
END $$;
