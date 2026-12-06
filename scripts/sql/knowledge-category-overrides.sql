ALTER TABLE public.winglet_knowledge_documents
  ADD COLUMN IF NOT EXISTS category_override boolean NOT NULL DEFAULT false;
