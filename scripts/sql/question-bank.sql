-- Additive migration. Run on WINGLET knowledge DB before enabling the module.
BEGIN;
CREATE TABLE IF NOT EXISTS public.winglet_question_categories (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 parent_id uuid REFERENCES public.winglet_question_categories(id) ON DELETE RESTRICT,
 name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 100),
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK (parent_id IS NULL OR parent_id <> id)
);
CREATE UNIQUE INDEX IF NOT EXISTS winglet_qb_category_name
 ON public.winglet_question_categories (coalesce(parent_id,'00000000-0000-0000-0000-000000000000'::uuid), lower(btrim(name)));
CREATE TABLE IF NOT EXISTS public.winglet_questions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 category_id uuid NOT NULL REFERENCES public.winglet_question_categories(id) ON DELETE RESTRICT,
 kind text NOT NULL CHECK (kind IN ('multiple_choice','true_false','short_answer','descriptive','scenario')),
 prompt text NOT NULL CHECK (length(btrim(prompt)) BETWEEN 1 AND 12000),
 choices jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(choices)='array'),
 correct_index integer,
 answer text NOT NULL DEFAULT '',
 explanation text NOT NULL DEFAULT '',
 tags text[] NOT NULL DEFAULT '{}',
 source text NOT NULL DEFAULT '',
 source_revision text NOT NULL DEFAULT '',
 verification text NOT NULL DEFAULT 'unverified' CHECK (verification IN ('unverified','verified','conflict','outdated')),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK (verification <> 'verified' OR length(btrim(source)) > 0),
 CHECK (
  (kind IN ('multiple_choice','true_false') AND jsonb_array_length(choices) BETWEEN 2 AND 10 AND correct_index IS NOT NULL AND correct_index >= 0 AND correct_index < jsonb_array_length(choices) AND answer='')
  OR (kind IN ('short_answer','descriptive','scenario') AND choices='[]'::jsonb AND correct_index IS NULL AND length(btrim(answer)) > 0)
 )
);
CREATE INDEX IF NOT EXISTS winglet_qb_questions_category ON public.winglet_questions(category_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS winglet_qb_questions_updated ON public.winglet_questions(updated_at DESC,id);
CREATE INDEX IF NOT EXISTS winglet_qb_questions_tags ON public.winglet_questions USING gin(tags);
REVOKE ALL ON public.winglet_question_categories, public.winglet_questions FROM PUBLIC;
INSERT INTO public.winglet_question_categories(name) VALUES
 ('Aircraft Systems'),('Flight Procedures'),('Limitations'),('Memory Items'),
 ('Meteorology'),('Performance'),('Aviation Security'),('Regulations & FOM'),
 ('CRM & Human Factors'),('Recurrent Training'),('Airport & Route Knowledge')
 ON CONFLICT DO NOTHING;
COMMIT;
