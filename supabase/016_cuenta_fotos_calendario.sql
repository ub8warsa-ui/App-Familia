-- 016: borrar mi cuenta, fotos de perfil, enlace de calendario para Google/Apple

-- ---------- Borrar mi cuenta ----------
-- Se borran el acceso, el correo y los avisos, y sales de tus círculos.
-- Lo compartido (citas, gastos, mensajes) se queda para los demás. Tu persona sigue en el círculo,
-- sin cuenta, para no romper las relaciones de tus hijos.
create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = public, auth as $$
declare
  uid uuid := auth.uid();
  pid uuid;
begin
  if uid is null then raise exception 'No has iniciado sesión'; end if;
  perform set_config('app.syncing', 'on', true);
  select id into pid from public.people where user_id = uid;

  if to_regclass('public.push_subscriptions') is not null then
    execute 'delete from public.push_subscriptions where user_id = $1' using uid;
  end if;
  delete from public.invites where created_by = uid and used_at is null;
  if to_regclass('public.calendar_tokens') is not null then
    execute 'delete from public.calendar_tokens where user_id = $1' using uid;
  end if;
  delete from public.family_members where user_id = uid;
  if pid is not null then
    update public.people set user_id = null, photo = null where id = pid;
    perform public.sync_around(pid);
  end if;

  -- La cuenta queda vacía y bloqueada (no se puede volver a entrar)
  update auth.users
     set email = 'borrada-' || uid::text || '@cuenta-borrada.invalid',
         encrypted_password = '', phone = null,
         raw_user_meta_data = '{}'::jsonb, banned_until = 'infinity'
   where id = uid;
  if to_regclass('auth.identities') is not null then execute 'delete from auth.identities where user_id = $1' using uid; end if;
  if to_regclass('auth.sessions') is not null then execute 'delete from auth.sessions where user_id = $1' using uid; end if;
  if to_regclass('auth.refresh_tokens') is not null then execute 'delete from auth.refresh_tokens where user_id = $1::text' using uid; end if;
end;
$$;
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- ---------- Fotos de perfil ----------
alter table public.people add column if not exists photo text;  -- ruta en el almacén «fotos»

insert into storage.buckets (id, name, public)
values ('fotos', 'fotos', false)
on conflict (id) do nothing;

-- La carpeta de cada foto es el id de la persona: la ve quien ve a la persona, la cambia quien la gestiona
create or replace function public.photo_person(path text)
returns uuid language sql immutable as $$
  select case when split_part(path, '/', 1) ~ '^[0-9a-f-]{36}$' then split_part(path, '/', 1)::uuid end;
$$;

drop policy if exists "fotos: ver" on storage.objects;
create policy "fotos: ver" on storage.objects for select to authenticated
  using (bucket_id = 'fotos' and public.can_see_person(public.photo_person(name)));
drop policy if exists "fotos: subir" on storage.objects;
create policy "fotos: subir" on storage.objects for insert to authenticated
  with check (bucket_id = 'fotos' and public.can_manage_person(public.photo_person(name)));
drop policy if exists "fotos: borrar" on storage.objects;
create policy "fotos: borrar" on storage.objects for delete to authenticated
  using (bucket_id = 'fotos' and public.can_manage_person(public.photo_person(name)));

create or replace function public.set_person_photo(p_person uuid, p_path text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.can_manage_person(p_person) then raise exception 'No puedes cambiar la foto de esta persona'; end if;
  if p_path is not null and public.photo_person(p_path) is distinct from p_person then raise exception 'Foto no válida'; end if;
  update public.people set photo = p_path where id = p_person;
end;
$$;
revoke execute on function public.set_person_photo(uuid, text) from public, anon;
grant execute on function public.set_person_photo(uuid, text) to authenticated;

-- ---------- Calendario en Google / Apple ----------
-- Un enlace secreto por persona; quien lo tenga ve tus calendarios, así que se puede cambiar
create table if not exists public.calendar_tokens (
  user_id uuid primary key references auth.users(id) on delete cascade,
  token text not null unique default md5(random()::text || clock_timestamp()::text) || md5(random()::text),
  created_at timestamptz not null default now()
);
alter table public.calendar_tokens enable row level security;
revoke all on public.calendar_tokens from anon, authenticated;

create or replace function public.my_calendar_token(p_new boolean default false)
returns text language plpgsql security definer set search_path = public, extensions as $$
declare t text;
begin
  if auth.uid() is null then raise exception 'No has iniciado sesión'; end if;
  if p_new then delete from public.calendar_tokens where user_id = auth.uid(); end if;
  insert into public.calendar_tokens (user_id) values (auth.uid()) on conflict (user_id) do nothing;
  select token into t from public.calendar_tokens where user_id = auth.uid();
  return t;
end;
$$;
revoke execute on function public.my_calendar_token(boolean) from public, anon;
grant execute on function public.my_calendar_token(boolean) to authenticated;

select 'ok' as listo;
