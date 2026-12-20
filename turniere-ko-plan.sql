-- K.-o.-Plan pro Turnier (beim Erstellen festgelegt, für die Vorschau im K.-o.-Reiter)
-- Im Supabase SQL-Editor ausführen. Bestehende Turniere bleiben ohne Plan (alles wie bisher).
alter table public.tournaments
  add column if not exists ko_plan_select text,
  add column if not exists ko_plan_amount integer,
  add column if not exists ko_plan_mode text;
