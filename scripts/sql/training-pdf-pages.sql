-- Private, derived text only. Never grant public access.
CREATE TABLE IF NOT EXISTS winglet_training_pdf_pages (
  document_id uuid NOT NULL REFERENCES winglet_training_pdfs(document_id) ON DELETE CASCADE,
  page_number integer NOT NULL CHECK (page_number > 0),
  source_key text NOT NULL,
  page_text text NOT NULL,
  total_pages integer NOT NULL CHECK (total_pages >= page_number),
  indexed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (document_id, page_number)
);
CREATE INDEX IF NOT EXISTS winglet_training_pdf_pages_search
  ON winglet_training_pdf_pages USING gin (to_tsvector('simple', page_text));
REVOKE ALL ON winglet_training_pdf_pages FROM PUBLIC;
