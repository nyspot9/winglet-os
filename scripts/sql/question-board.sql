-- Question Board: isolated from document storage; run before production deployment.
CREATE TABLE IF NOT EXISTS public.winglet_question_boards (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 owner_id text NOT NULL,
 title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 120),
 created_at timestamptz NOT NULL DEFAULT now(),
 archived_at timestamptz,
 UNIQUE (id, owner_id)
);
CREATE TABLE IF NOT EXISTS public.winglet_questions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 board_id uuid NOT NULL,
 owner_id text NOT NULL,
 question text NOT NULL CHECK (char_length(btrim(question)) BETWEEN 1 AND 1000),
 status text NOT NULL DEFAULT 'todo' CHECK (status IN ('todo','review','done')),
 created_at timestamptz NOT NULL DEFAULT now(),
 archived_at timestamptz,
 FOREIGN KEY (board_id,owner_id) REFERENCES public.winglet_question_boards(id,owner_id)
);
CREATE INDEX IF NOT EXISTS winglet_question_boards_owner_idx ON public.winglet_question_boards(owner_id,created_at) WHERE archived_at IS NULL;
CREATE INDEX IF NOT EXISTS winglet_questions_board_idx ON public.winglet_questions(owner_id,board_id,created_at) WHERE archived_at IS NULL;
REVOKE ALL ON public.winglet_question_boards, public.winglet_questions FROM PUBLIC;
