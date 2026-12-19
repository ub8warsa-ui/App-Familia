-- =====================================================================
-- App Familia · esquema de base de datos (Supabase / PostgreSQL)
-- Pegar entero en Supabase → SQL Editor → New query → Run.
-- Se puede ejecutar más de una vez sin romper nada.
-- =====================================================================

-- ---------- Tablas ----------

create table if not exists public.families (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  custody_type text not null default 'alternate_weeks'
    check (custody_type in ('alternate_weeks', 'none')),
  custody_anchor date,                 -- lunes de una semana de referencia
  custody_first text check (custody_first in ('mama', 'papa')),
  handover_time text default '18:00',  -- hora del cambio de casa (domingo)
  join_code text not null unique default upper(substr(md5(random()::text), 1, 6)),
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now()
);

create table if not exists public.family_members (
  family_id uuid not null references public.families(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  display_name text not null,
  role text not null check (role in ('mama', 'papa', 'otro')),
  created_at timestamptz not null default now(),
  primary key (family_id, user_id)
);

create table if not exists public.children (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  name text not null,
  birthdate date,
  allergies text,
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists public.pets (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  name text not null,
  kind text,
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  title text not null,
  date date not null,
  time text,
  child_id uuid references public.children(id) on delete set null,
  notes text,
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now()
);

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  concept text not null,
  amount numeric(10, 2) not null check (amount > 0),
  paid_by uuid not null references auth.users(id),
  for_who text,
  date date not null default current_date,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now()
);

create index if not exists events_family_date on public.events (family_id, date);
create index if not exists expenses_family_date on public.expenses (family_id, date desc);

-- ---------- Funciones de ayuda ----------

-- ¿El usuario actual pertenece a esta familia?
create or replace function public.is_member(fid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.family_members where family_id = fid and user_id = auth.uid()
  );
$$;

-- Crear una familia y apuntarse como primer miembro, en un solo paso
create or replace function public.create_family(
  p_name text, p_display_name text, p_role text,
  p_custody_type text, p_custody_anchor date, p_custody_first text, p_handover_time text
) returns uuid language plpgsql security definer set search_path = public as $$
declare fid uuid;
begin
  if auth.uid() is null then raise exception 'No has iniciado sesión'; end if;
  insert into public.families (name, custody_type, custody_anchor, custody_first, handover_time, created_by)
  values (p_name, p_custody_type, p_custody_anchor, p_custody_first, p_handover_time, auth.uid())
  returning id into fid;
  insert into public.family_members (family_id, user_id, display_name, role)
  values (fid, auth.uid(), p_display_name, p_role);
  return fid;
end;
$$;

-- Unirse a una familia con el código de invitación
create or replace function public.join_family(p_code text, p_display_name text, p_role text)
returns uuid language plpgsql security definer set search_path = public as $$
declare fid uuid;
begin
  if auth.uid() is null then raise exception 'No has iniciado sesión'; end if;
  select id into fid from public.families where join_code = upper(trim(p_code));
  if fid is null then raise exception 'Código no válido'; end if;
  insert into public.family_members (family_id, user_id, display_name, role)
  values (fid, auth.uid(), p_display_name, p_role)
  on conflict (family_id, user_id) do update set display_name = excluded.display_name, role = excluded.role;
  return fid;
end;
$$;

grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant execute on function public.is_member(uuid) to authenticated;
grant execute on function public.create_family(text, text, text, text, date, text, text) to authenticated;
grant execute on function public.join_family(text, text, text) to authenticated;

-- ---------- Seguridad: cada familia solo ve lo suyo ----------

alter table public.families enable row level security;
alter table public.family_members enable row level security;
alter table public.children enable row level security;
alter table public.pets enable row level security;
alter table public.events enable row level security;
alter table public.expenses enable row level security;

drop policy if exists "families: miembros leen" on public.families;
create policy "families: miembros leen" on public.families
  for select to authenticated using (public.is_member(id));
drop policy if exists "families: miembros editan" on public.families;
create policy "families: miembros editan" on public.families
  for update to authenticated using (public.is_member(id)) with check (public.is_member(id));

drop policy if exists "members: miembros leen" on public.family_members;
create policy "members: miembros leen" on public.family_members
  for select to authenticated using (public.is_member(family_id));
drop policy if exists "members: cada uno edita lo suyo" on public.family_members;
create policy "members: cada uno edita lo suyo" on public.family_members
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

do $$
declare t text;
begin
  foreach t in array array['children', 'pets', 'events', 'expenses'] loop
    execute format('drop policy if exists "%1$s: miembros" on public.%1$I', t);
    execute format(
      'create policy "%1$s: miembros" on public.%1$I for all to authenticated
         using (public.is_member(family_id)) with check (public.is_member(family_id))', t);
  end loop;
end $$;
