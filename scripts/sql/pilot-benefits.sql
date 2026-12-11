-- Apply using the existing private WINGLET database migration process.
CREATE TABLE IF NOT EXISTS public.winglet_pilot_benefits (
  account_id text PRIMARY KEY,
  records jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(records) = 'array'),
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.winglet_pilot_benefits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.winglet_pilot_benefits FROM PUBLIC;
-- Access is through the authenticated server route using the existing trusted server DB role.
