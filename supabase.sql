-- Comptes de Cinephile : un pseudo + un code secret. À exécuter une fois dans Supabase › SQL Editor (relançable sans risque).
-- Table séparée de celles des autres sites. Elle n'est jamais lisible directement : tout passe par les fonctions cine_*,
-- qui vérifient le code (haché avec bcrypt) ou le jeton de session. Après 5 codes faux de suite : compte bloqué 10 minutes.
create extension if not exists pgcrypto with schema extensions;

create table if not exists public.cinephiles (
  username text primary key check (username ~ '^[a-z0-9_.-]{3,20}$'),
  pass_hash text not null,
  tokens text[] not null default '{}',
  data jsonb not null default '{}'::jsonb,
  fails smallint not null default 0,
  locked_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.cinephiles enable row level security;
revoke all on public.cinephiles from anon, authenticated;

create or replace function public.cine_register(p_user text, p_code text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare u text := lower(btrim(p_user)); t text := encode(gen_random_bytes(24), 'hex');
begin
  if u is null or u !~ '^[a-z0-9_.-]{3,20}$' then return jsonb_build_object('ok', false, 'err', 'name'); end if;
  if p_code is null or char_length(p_code) < 6 or char_length(p_code) > 32 then return jsonb_build_object('ok', false, 'err', 'code'); end if;
  insert into cinephiles (username, pass_hash, tokens)
    values (u, crypt(p_code, gen_salt('bf', 8)), array[encode(digest(t, 'sha256'), 'hex')])
    on conflict (username) do nothing;
  if not found then return jsonb_build_object('ok', false, 'err', 'taken'); end if;
  return jsonb_build_object('ok', true, 'tok', t, 'user', u);
end $$;

-- Vérifie le code et tient le compte des essais ; renvoie null si tout va bien, sinon l'erreur.
create or replace function public.cine_check(u text, p_code text) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare r cinephiles;
begin
  select * into r from cinephiles where username = u for update;
  if not found then return 'nouser'; end if;
  if r.locked_until is not null and r.locked_until > now() then return 'locked'; end if;
  if p_code is null or crypt(p_code, r.pass_hash) <> r.pass_hash then
    update cinephiles set fails = case when fails >= 4 then 0 else fails + 1 end,
      locked_until = case when fails >= 4 then now() + interval '10 minutes' else null end where username = u;
    return 'bad';
  end if;
  update cinephiles set fails = 0, locked_until = null where username = u;
  return null;
end $$;

create or replace function public.cine_login(p_user text, p_code text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare u text := lower(btrim(p_user)); e text; t text := encode(gen_random_bytes(24), 'hex'); d jsonb;
begin
  e := cine_check(u, p_code);
  if e is not null then return jsonb_build_object('ok', false, 'err', e); end if;
  update cinephiles set tokens = (array[encode(digest(t, 'sha256'), 'hex')] || tokens)[1:8] where username = u returning data into d;
  return jsonb_build_object('ok', true, 'tok', t, 'user', u, 'data', d);
end $$;

create or replace function public.cine_load(p_user text, p_tok text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare d jsonb;
begin
  select data into d from cinephiles where username = lower(btrim(p_user)) and encode(digest(coalesce(p_tok, ''), 'sha256'), 'hex') = any(tokens);
  if not found then return jsonb_build_object('ok', false, 'err', 'auth'); end if;
  return jsonb_build_object('ok', true, 'data', d);
end $$;

-- Fusionne film par film : pour chaque film, la modification la plus récente (champ m) gagne.
-- Deux appareils ouverts en même temps ne s'effacent donc pas l'un l'autre. Renvoie la bibliothèque fusionnée.
create or replace function public.cine_save(p_user text, p_tok text, p_data jsonb) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare d jsonb; f jsonb; u text := lower(btrim(p_user));
begin
  if p_data is null or jsonb_typeof(p_data) <> 'object' or jsonb_typeof(p_data->'films') is distinct from 'object'
    or pg_column_size(p_data) > 3000000 then return jsonb_build_object('ok', false, 'err', 'big'); end if;
  select data into d from cinephiles where username = u and encode(digest(coalesce(p_tok, ''), 'sha256'), 'hex') = any(tokens) for update;
  if not found then return jsonb_build_object('ok', false, 'err', 'auth'); end if;
  select coalesce(jsonb_object_agg(k, v), '{}'::jsonb) into f from (
    select distinct on (k) k, v from (
      select key k, value v, 0 o from jsonb_each(coalesce(d->'films', '{}'::jsonb))
      union all select key, value, 1 from jsonb_each(p_data->'films')) x
    order by k, case when jsonb_typeof(v->'m') = 'number' then (v->>'m')::numeric else 0 end desc, o desc) y;
  d := jsonb_build_object('films', f);
  if pg_column_size(d) > 3000000 then return jsonb_build_object('ok', false, 'err', 'big'); end if;
  update cinephiles set data = d, updated_at = now() where username = u;
  return jsonb_build_object('ok', true, 'data', d);
end $$;

create or replace function public.cine_logout(p_user text, p_tok text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
begin
  update cinephiles set tokens = array_remove(tokens, encode(digest(coalesce(p_tok, ''), 'sha256'), 'hex')) where username = lower(btrim(p_user));
  return jsonb_build_object('ok', true);
end $$;

-- Supprimer son compte et sa bibliothèque en ligne : le code est redemandé.
create or replace function public.cine_delete(p_user text, p_code text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare u text := lower(btrim(p_user)); e text;
begin
  e := cine_check(u, p_code);
  if e is not null then return jsonb_build_object('ok', false, 'err', e); end if;
  delete from cinephiles where username = u;
  return jsonb_build_object('ok', true);
end $$;

revoke execute on function public.cine_check(text, text) from public, anon, authenticated;
revoke execute on function public.cine_register(text, text), public.cine_login(text, text), public.cine_load(text, text), public.cine_save(text, text, jsonb), public.cine_logout(text, text), public.cine_delete(text, text) from public;
grant execute on function public.cine_register(text, text), public.cine_login(text, text), public.cine_load(text, text), public.cine_save(text, text, jsonb), public.cine_logout(text, text), public.cine_delete(text, text) to anon, authenticated;
