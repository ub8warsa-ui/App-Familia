-- 008 · Cuidado de mayores
-- Una familia puede ser de hijos (kids) o para cuidar de un mayor (care).
-- En las de cuidado, los hermanos se turnan y comparten gastos entre todos.
-- Se puede ejecutar varias veces sin problema.

-- Tipo de familia
alter table public.families add column if not exists kind text not null default 'kids';
alter table public.families drop constraint if exists families_kind_check;
alter table public.families add constraint families_kind_check check (kind in ('kids', 'care'));

-- Turnos entre varios: orden de las personas, días de cada turno y desde cuándo
alter table public.families add column if not exists care_rotation uuid[];
alter table public.families add column if not exists care_turn_days int;
alter table public.families add column if not exists care_anchor date;
alter table public.families drop constraint if exists families_care_turn_days_check;
alter table public.families add constraint families_care_turn_days_check check (care_turn_days is null or care_turn_days between 1 and 60);

-- Nuevo papel: familiar que cuida (hijo/a, hermano/a…). Tiene los mismos derechos que mamá/papá
alter table public.family_members drop constraint if exists family_members_role_check;
alter table public.family_members add constraint family_members_role_check check (role in ('mama', 'papa', 'cuida', 'otro'));

create or replace function public.is_parent(fid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.family_members
    where family_id = fid and user_id = auth.uid() and role in ('mama', 'papa', 'cuida') and access = 'full'
  );
$$;

-- Pagos entre hermanos: a quién va el pago (con dos padres no hacía falta)
alter table public.expenses add column if not exists paid_to uuid references auth.users(id) on delete set null;

-- Categorías de gastos propias del cuidado
alter table public.expenses drop constraint if exists expenses_category_check;
alter table public.expenses add constraint expenses_category_check
  check (category in ('ropa', 'colegio', 'comedor', 'extraescolares', 'salud', 'ocio', 'mascotas', 'cuidados', 'hogar', 'otros'));

-- Crear una familia de cuidado en un paso: familia + quien la crea + la persona cuidada
create or replace function public.create_care_family(
  p_name text, p_display_name text, p_person text, p_turn_days int
) returns uuid language plpgsql security definer set search_path = public as $$
declare fid uuid;
begin
  if auth.uid() is null then raise exception 'No has iniciado sesión'; end if;
  if coalesce(trim(p_person), '') = '' then raise exception 'Escribe a quién vais a cuidar'; end if;
  insert into public.families (name, kind, custody_type, care_turn_days, care_anchor, created_by)
  values (
    coalesce(nullif(trim(p_name), ''), 'Cuidado de ' || trim(p_person)), 'care', 'none',
    p_turn_days, (date_trunc('week', now() at time zone 'Europe/Madrid'))::date, auth.uid()
  )
  returning id into fid;
  insert into public.family_members (family_id, user_id, display_name, role, access)
  values (fid, auth.uid(), p_display_name, 'cuida', 'full');
  insert into public.children (family_id, name) values (fid, trim(p_person));
  return fid;
end;
$$;
grant execute on function public.create_care_family(text, text, text, int) to authenticated;

-- Diario: cómo ha ido el día (lo escriben quien cuida y la cuidadora)
create table if not exists public.care_notes (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  child_id uuid references public.children(id) on delete cascade,
  author uuid not null default auth.uid() references auth.users(id),
  body text not null check (char_length(body) between 1 and 2000),
  mood text check (mood in ('bien', 'regular', 'mal')),
  created_at timestamptz not null default now()
);
create index if not exists care_notes_family on public.care_notes (family_id, created_at desc);
alter table public.care_notes enable row level security;
grant select, insert, delete on public.care_notes to authenticated;

drop policy if exists "care_notes: leer" on public.care_notes;
create policy "care_notes: leer" on public.care_notes for select to authenticated
  using (public.member_access(family_id) in ('full', 'care'));
drop policy if exists "care_notes: escribir" on public.care_notes;
create policy "care_notes: escribir" on public.care_notes for insert to authenticated
  with check (author = auth.uid() and public.member_access(family_id) in ('full', 'care'));
drop policy if exists "care_notes: borrar lo suyo" on public.care_notes;
create policy "care_notes: borrar lo suyo" on public.care_notes for delete to authenticated
  using (author = auth.uid());
