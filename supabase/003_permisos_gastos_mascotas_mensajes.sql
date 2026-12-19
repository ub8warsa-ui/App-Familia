-- =====================================================================
-- App Familia · ampliación 003
-- Permisos por persona, gastos completos, mascotas completas y mensajes.
-- Requiere haber ejecutado antes 002_ampliacion.sql.
-- Se puede ejecutar más de una vez sin romper nada.
-- =====================================================================

-- ---------- Niveles de acceso ----------
-- full     → todo (padres)
-- care     → calendario, tareas, fichas y salud (p. ej. abuelos, niñera)
-- calendar → solo calendario, recogidas y tareas
-- pets     → solo mascotas

alter table public.family_members add column if not exists access text not null default 'full';
alter table public.family_members drop constraint if exists family_members_access_check;
alter table public.family_members add constraint family_members_access_check
  check (access in ('full', 'care', 'calendar', 'pets'));

create or replace function public.member_access(fid uuid)
returns text language sql stable security definer set search_path = public as $$
  select access from public.family_members where family_id = fid and user_id = auth.uid();
$$;

create or replace function public.is_parent(fid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.family_members
    where family_id = fid and user_id = auth.uid() and role in ('mama', 'papa') and access = 'full'
  );
$$;

grant execute on function public.member_access(uuid) to authenticated;
grant execute on function public.is_parent(uuid) to authenticated;

-- Quien se une como «otro» empieza viendo solo el calendario
create or replace function public.join_family(p_code text, p_display_name text, p_role text)
returns uuid language plpgsql security definer set search_path = public as $$
declare fid uuid;
begin
  if auth.uid() is null then raise exception 'No has iniciado sesión'; end if;
  select id into fid from public.families where join_code = upper(trim(p_code));
  if fid is null then raise exception 'Código no válido'; end if;
  insert into public.family_members (family_id, user_id, display_name, role, access)
  values (fid, auth.uid(), p_display_name, p_role, case when p_role = 'otro' then 'calendar' else 'full' end)
  on conflict (family_id, user_id) do update set display_name = excluded.display_name;
  return fid;
end;
$$;

-- Nadie puede subirse a sí mismo el nivel de acceso ni cambiarse de rol
create or replace function public.guard_member_update()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (new.access is distinct from old.access or new.role is distinct from old.role)
     and not public.is_parent(old.family_id) then
    raise exception 'Solo los padres pueden cambiar permisos';
  end if;
  return new;
end;
$$;
drop trigger if exists guard_member_update on public.family_members;
create trigger guard_member_update before update on public.family_members
  for each row execute function public.guard_member_update();

-- ---------- Gastos completos ----------

alter table public.families add column if not exists expense_split_mama int not null default 50;
alter table public.families drop constraint if exists families_expense_split_check;
alter table public.families add constraint families_expense_split_check check (expense_split_mama between 0 and 100);

alter table public.expenses add column if not exists category text not null default 'otros';
alter table public.expenses drop constraint if exists expenses_category_check;
alter table public.expenses add constraint expenses_category_check
  check (category in ('ropa', 'colegio', 'comedor', 'extraescolares', 'salud', 'ocio', 'mascotas', 'otros'));
alter table public.expenses add column if not exists receipt_path text;
alter table public.expenses add column if not exists split_mama int;           -- % que paga mamá en este gasto
alter table public.expenses add column if not exists is_settlement boolean not null default false;  -- pago para saldar

-- ---------- Mascotas completas ----------

alter table public.pets add column if not exists birthdate date;
alter table public.pets add column if not exists chip text;
alter table public.pets add column if not exists vet text;
alter table public.pets add column if not exists vet_phone text;
alter table public.pets add column if not exists food text;
alter table public.pets add column if not exists keeper text not null default 'children';
alter table public.pets drop constraint if exists pets_keeper_check;
alter table public.pets add constraint pets_keeper_check check (keeper in ('children', 'mama', 'papa'));

alter table public.health_records alter column child_id drop not null;
alter table public.health_records add column if not exists pet_id uuid references public.pets(id) on delete cascade;
alter table public.health_records drop constraint if exists health_records_kind_check;
alter table public.health_records add constraint health_records_kind_check
  check (kind in ('vacuna', 'medicacion', 'consulta', 'desparasitacion'));
alter table public.health_records drop constraint if exists health_records_owner_check;
alter table public.health_records add constraint health_records_owner_check check (child_id is not null or pet_id is not null);

alter table public.documents add column if not exists pet_id uuid references public.pets(id) on delete cascade;

-- ---------- Mensajes (historial que no se puede editar ni borrar) ----------

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  sender uuid not null default auth.uid() references auth.users(id),
  body text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index if not exists messages_family on public.messages (family_id, created_at);
alter table public.messages enable row level security;
grant select, insert on public.messages to authenticated;

-- Mensajes en tiempo real
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table public.messages;
    exception when duplicate_object then null;
    end;
  end if;
end $$;

-- ---------- Reglas de acceso (sustituyen a las anteriores) ----------

grant select, insert, update, delete on all tables in schema public to authenticated;

-- Familia: la ven todos sus miembros; solo los padres la cambian
drop policy if exists "families: miembros editan" on public.families;
drop policy if exists "families: padres editan" on public.families;
create policy "families: padres editan" on public.families
  for update to authenticated using (public.is_parent(id)) with check (public.is_parent(id));

-- Miembros: cada uno edita su nombre; los padres gestionan a los demás
drop policy if exists "members: cada uno edita lo suyo" on public.family_members;
drop policy if exists "members: editar" on public.family_members;
create policy "members: editar" on public.family_members
  for update to authenticated
  using (user_id = auth.uid() or public.is_parent(family_id))
  with check (user_id = auth.uid() or public.is_parent(family_id));
drop policy if exists "members: salir o quitar" on public.family_members;
create policy "members: salir o quitar" on public.family_members
  for delete to authenticated using (user_id = auth.uid() or public.is_parent(family_id));

-- Quita las reglas genéricas «miembros» de la 001/002
do $$
declare t text;
begin
  foreach t in array array['children', 'pets', 'events', 'expenses', 'custody_changes', 'tasks', 'health_records', 'documents'] loop
    execute format('drop policy if exists "%1$s: miembros" on public.%1$I', t);
    execute format('drop policy if exists "%1$s: leer" on public.%1$I', t);
    execute format('drop policy if exists "%1$s: escribir" on public.%1$I', t);
  end loop;
end $$;

-- Hijos: todos los miembros ven los nombres; solo los padres y cuidadores editan
create policy "children: leer" on public.children for select to authenticated using (public.is_member(family_id));
create policy "children: escribir" on public.children for all to authenticated
  using (public.member_access(family_id) in ('full', 'care')) with check (public.member_access(family_id) in ('full', 'care'));

-- Mascotas: todos
create policy "pets: leer" on public.pets for all to authenticated
  using (public.is_member(family_id)) with check (public.is_member(family_id));

-- Calendario, cambios y tareas: todos menos «solo mascotas»
create policy "events: leer" on public.events for all to authenticated
  using (public.member_access(family_id) in ('full', 'care', 'calendar'))
  with check (public.member_access(family_id) in ('full', 'care', 'calendar'));
create policy "tasks: leer" on public.tasks for all to authenticated
  using (public.member_access(family_id) in ('full', 'care', 'calendar'))
  with check (public.member_access(family_id) in ('full', 'care', 'calendar'));
create policy "custody_changes: leer" on public.custody_changes for select to authenticated
  using (public.member_access(family_id) in ('full', 'care', 'calendar'));
create policy "custody_changes: escribir" on public.custody_changes for all to authenticated
  using (public.is_parent(family_id)) with check (public.is_parent(family_id));

-- Gastos: solo acceso completo
create policy "expenses: leer" on public.expenses for all to authenticated
  using (public.member_access(family_id) = 'full') with check (public.member_access(family_id) = 'full');

-- Salud y documentos: padres y cuidadores; los de mascotas, también «solo mascotas»
create policy "health_records: leer" on public.health_records for all to authenticated
  using (public.member_access(family_id) in ('full', 'care') or (pet_id is not null and public.member_access(family_id) = 'pets'))
  with check (public.member_access(family_id) in ('full', 'care') or (pet_id is not null and public.member_access(family_id) = 'pets'));
create policy "documents: leer" on public.documents for all to authenticated
  using (public.member_access(family_id) in ('full', 'care') or (pet_id is not null and public.member_access(family_id) = 'pets'))
  with check (public.member_access(family_id) in ('full', 'care') or (pet_id is not null and public.member_access(family_id) = 'pets'));

-- Mensajes: solo acceso completo; se pueden leer y escribir, nunca editar ni borrar
drop policy if exists "messages: leer" on public.messages;
create policy "messages: leer" on public.messages for select to authenticated
  using (public.member_access(family_id) = 'full');
drop policy if exists "messages: escribir" on public.messages;
create policy "messages: escribir" on public.messages for insert to authenticated
  with check (public.member_access(family_id) = 'full' and sender = auth.uid());

-- ---------- Archivos: misma lógica según la carpeta ----------
-- <familia>/expenses/…  → solo acceso completo
-- <familia>/pets/…      → padres, cuidadores y «solo mascotas»
-- <familia>/<hijo>/…    → padres y cuidadores
create or replace function public.is_member_path(p_name text)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare acc text; folder text;
begin
  acc := public.member_access(split_part(p_name, '/', 1)::uuid);
  folder := split_part(p_name, '/', 2);
  if acc is null then return false; end if;
  if folder = 'expenses' then return acc = 'full'; end if;
  if folder = 'pets' then return acc in ('full', 'care', 'pets'); end if;
  return acc in ('full', 'care');
exception when others then
  return false;
end;
$$;
