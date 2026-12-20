-- Sportart pro Turnier (Emblem auf der Turnierkarte)
-- Im Supabase SQL-Editor ausführen. Bestehende Turniere bekommen automatisch "beerpong".
alter table public.tournaments
  add column if not exists sport text not null default 'beerpong';
