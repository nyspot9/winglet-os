-- Apply via existing trusted private database migration process.
CREATE TABLE IF NOT EXISTS public.winglet_career_mobility (
 account_id text PRIMARY KEY,
 data jsonb NOT NULL CHECK (jsonb_typeof(data)='object'),
 revision integer NOT NULL DEFAULT 1 CHECK(revision>0),
 updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.winglet_career_mobility ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.winglet_career_mobility FROM PUBLIC;
