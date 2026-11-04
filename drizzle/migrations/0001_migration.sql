CREATE TABLE public.api_slots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  slot_key text NOT NULL,
  api_key text NOT NULL,
  label text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, slot_key)
);
ALTER TABLE public.api_slots ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.api_slots TO authenticated;
CREATE POLICY "own slots select" ON public.api_slots FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "own slots insert" ON public.api_slots FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "own slots update" ON public.api_slots FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "own slots delete" ON public.api_slots FOR DELETE TO authenticated USING (auth.uid() = user_id);