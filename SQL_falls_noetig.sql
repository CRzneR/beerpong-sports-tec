-- Benutzernamen ändern: höchstens alle 30 Tage (gilt für Web-App UND Store-App).
-- NUR ausführen, wenn sql/05_username_change.sql aus der Store-App-Arbeit noch NICHT
-- in deiner Supabase-Datenbank läuft. Mehrfaches Ausführen schadet nicht.

alter table public.players add column if not exists username_changed_at timestamptz;

create or replace function public.change_own_username(p_name text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_name text := btrim(coalesce(p_name, ''));
  v_player public.players%rowtype;
begin
  if v_uid is null then
    return jsonb_build_object('status', 'not_allowed');
  end if;

  if char_length(v_name) < 3 or char_length(v_name) > 20
     or v_name !~ '^[[:alnum:]_. -]+$' then
    return jsonb_build_object('status', 'invalid');
  end if;

  select * into v_player from public.players where user_id = v_uid limit 1;

  if not found then
    return jsonb_build_object('status', 'no_player');
  end if;

  if v_player.name = v_name then
    return jsonb_build_object('status', 'unchanged');
  end if;

  if v_player.username_changed_at is not null
     and v_player.username_changed_at + interval '30 days' > now() then
    return jsonb_build_object(
      'status', 'too_soon',
      'next_change_at', v_player.username_changed_at + interval '30 days'
    );
  end if;

  if exists (
    select 1 from public.players
    where user_id is not null and id <> v_player.id and lower(name) = lower(v_name)
  ) then
    return jsonb_build_object('status', 'taken');
  end if;

  perform set_config('app.username_change', '1', true);

  update public.players
     set name = v_name, username_changed_at = now()
   where id = v_player.id;

  update auth.users
     set raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb)
                              || jsonb_build_object('username', v_name)
   where id = v_uid;

  return jsonb_build_object('status', 'changed', 'next_change_at', now() + interval '30 days');
end;
$$;

grant execute on function public.change_own_username(text) to authenticated;

-- Direkte Namensänderungen innerhalb der Sperrfrist blocken (alles läuft über die Funktion oben).
create or replace function public.guard_username_change()
returns trigger
language plpgsql
as $$
begin
  if new.name is distinct from old.name
     and old.user_id is not null
     and coalesce(current_setting('app.username_change', true), '') <> '1'
     and old.username_changed_at is not null
     and old.username_changed_at + interval '30 days' > now() then
    raise exception 'username_cooldown' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

drop trigger if exists guard_username_change on public.players;

create trigger guard_username_change
  before update on public.players
  for each row execute function public.guard_username_change();
