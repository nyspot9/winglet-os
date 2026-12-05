-- Additive migration: the existing manual index remains intact.
ALTER TABLE public.winglet_training_pdf_pages
  ADD COLUMN IF NOT EXISTS source_etag text;
CREATE TABLE IF NOT EXISTS public.winglet_training_pdf_index_jobs (
  document_id uuid PRIMARY KEY REFERENCES public.winglet_training_pdfs(document_id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','running','complete','error')),
  next_page integer NOT NULL DEFAULT 1 CHECK (next_page > 0),
  total_pages integer CHECK (total_pages > 0),
  source_etag text,
  lease_token uuid,
  lease_until timestamptz,
  attempt_count integer NOT NULL DEFAULT 0,
  last_error text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON public.winglet_training_pdf_index_jobs FROM PUBLIC;
