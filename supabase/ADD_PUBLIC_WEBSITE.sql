-- Additive, non-destructive migration for Public Library Websites, Short Subdomains & Geolocation.
-- Safe to run on live production databases (idempotent).

ALTER TABLE public.libraries
  ADD COLUMN IF NOT EXISTS subdomain TEXT,
  ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION;

CREATE UNIQUE INDEX IF NOT EXISTS idx_libraries_unique_subdomain
  ON public.libraries (LOWER(subdomain))
  WHERE subdomain IS NOT NULL;

ALTER TABLE public.library_settings
  ADD COLUMN IF NOT EXISTS website_config JSONB NOT NULL DEFAULT '{}'::jsonb;
