-- Karo Padhai – Official Partner Programme Schema
-- Safe to apply: creates new partner tables only; does not modify existing rows.

CREATE TABLE IF NOT EXISTS public.partners (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  phone TEXT NOT NULL UNIQUE,
  email TEXT,
  upi_id TEXT,
  city TEXT,
  passcode_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('pending', 'active', 'suspended')),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_partners_code ON public.partners (partner_code);
CREATE INDEX IF NOT EXISTS idx_partners_phone ON public.partners (phone);

CREATE TABLE IF NOT EXISTS public.partner_referrals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id UUID NOT NULL REFERENCES public.partners(id) ON DELETE CASCADE,
  library_id UUID NOT NULL UNIQUE REFERENCES public.libraries(id) ON DELETE CASCADE,
  library_slug TEXT NOT NULL,
  library_name TEXT NOT NULL,
  attributed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  first_paid_at TIMESTAMPTZ,
  commission_ends_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'attributed' CHECK (status IN ('attributed', 'active', 'cancelled', 'flagged')),
  flag_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_partner_referrals_partner ON public.partner_referrals (partner_id);
CREATE INDEX IF NOT EXISTS idx_partner_referrals_status ON public.partner_referrals (status);

CREATE TABLE IF NOT EXISTS public.partner_commissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id UUID NOT NULL REFERENCES public.partners(id) ON DELETE CASCADE,
  referral_id UUID NOT NULL REFERENCES public.partner_referrals(id) ON DELETE CASCADE,
  library_id UUID NOT NULL REFERENCES public.libraries(id) ON DELETE CASCADE,
  billing_month TEXT NOT NULL, -- YYYY-MM
  plan_amount NUMERIC(10, 2) NOT NULL,
  tier_applied TEXT NOT NULL CHECK (tier_applied IN ('standard', 'growth')),
  commission_amount NUMERIC(10, 2) NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'paid', 'reversed')),
  source_request_id UUID,
  notes TEXT,
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (referral_id, billing_month)
);

CREATE INDEX IF NOT EXISTS idx_partner_commissions_partner_month ON public.partner_commissions (partner_id, billing_month);
CREATE INDEX IF NOT EXISTS idx_partner_commissions_status ON public.partner_commissions (status);

ALTER TABLE public.libraries
  ADD COLUMN IF NOT EXISTS referred_by_code TEXT;

-- Airtight RLS: lock down direct anon/authenticated PostgREST access; service_role only
ALTER TABLE public.partners ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.partner_referrals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.partner_commissions ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.partners FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.partner_referrals FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.partner_commissions FROM PUBLIC, anon, authenticated;

GRANT ALL ON TABLE public.partners TO service_role;
GRANT ALL ON TABLE public.partner_referrals TO service_role;
GRANT ALL ON TABLE public.partner_commissions TO service_role;
