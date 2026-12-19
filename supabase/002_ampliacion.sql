-- =====================================================================
-- App Familia · ampliación 002
-- Custodia avanzada, pantalla Hoy completa y fichas completas.
-- Pegar entero en Supabase → SQL Editor → New query → Run.
-- Se puede ejecutar más de una vez sin romper nada.
-- =====================================================================

-- ---------- Familia: modelos de custodia y comunidad autónoma ----------

alter table public.families add column if not exists custody_cycle text;   -- 14 letras A/B, empezando en lunes
alter table public.families add column if not exists region text;          -- p. ej. ES-MD (para festivos)
alter table public.families drop constraint if exists families_custody_type_check;
alter table public.families add constraint families_custody_type_check
  check (custody_type in ('alternate_weeks', 'alternate_weekends', '2-2-3', '2-2-5-5', 'sole', 'custom', 'none'));

-- Cambios puntuales de custodia (vacaciones, intercambios de días…)
create table if not exists public.custody_changes (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  start_date date not null,
  end_date date not null,
  guardian text not null check (guardian in ('mama', 'papa')),
  reason text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  requested_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  check (end_date >= start_date)
);
create index if not exists custody_changes_family on public.custody_changes (family_id, start_date);

-- ---------- Eventos: tipo y quién se encarga ----------

alter table public.events add column if not exists category text not null default 'general';
alter table public.events drop constraint if exists events_category_check;
alter table public.events add constraint events_category_check
  check (category in ('general', 'medico', 'colegio', 'extraescolar', 'cumple', 'recogida', 'vacaciones'));
alter table public.events add column if not exists assigned_to text;      -- «Papá», «Abuela Carmen»…

-- ---------- Tareas y cosas para llevar entre casas ----------

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  kind text not null default 'task' check (kind in ('task', 'pack')),
  title text not null,
  done boolean not null default false,
  due_date date,
  child_id uuid references public.children(id) on delete set null,
  assigned_to text,
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now()
);
create index if not exists tasks_family on public.tasks (family_id, done);

-- ---------- Fichas completas ----------

alter table public.children add column if not exists blood_type text;
alter table public.children add column if not exists health_card text;
alter table public.children add column if not exists pediatrician text;
alter table public.children add column if not exists pediatrician_phone text;
alter table public.children add column if not exists health_center text;
alter table public.children add column if not exists school text;
alter table public.children add column if not exists school_course text;
alter table public.children add column if not exists tutor text;
alter table public.children add column if not exists school_phone text;

-- Vacunas, medicación y consultas
create table if not exists public.health_records (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  child_id uuid not null references public.children(id) on delete cascade,
  kind text not null check (kind in ('vacuna', 'medicacion', 'consulta')),
  title text not null,
  date date,
  end_date date,
  dose text,
  schedule text,
  notes text,
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now()
);
create index if not exists health_records_child on public.health_records (child_id, kind);

-- Documentos (el archivo va en Storage, aquí solo la referencia)
create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  child_id uuid references public.children(id) on delete cascade,
  title text not null,
  path text not null,
  mime text,
  size bigint,
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now()
);

-- ---------- Seguridad de las tablas nuevas ----------

grant select, insert, update, delete on all tables in schema public to authenticated;

alter table public.custody_changes enable row level security;
alter table public.tasks enable row level security;
alter table public.health_records enable row level security;
alter table public.documents enable row level security;

do $$
declare t text;
begin
  foreach t in array array['custody_changes', 'tasks', 'health_records', 'documents'] loop
    execute format('drop policy if exists "%1$s: miembros" on public.%1$I', t);
    execute format(
      'create policy "%1$s: miembros" on public.%1$I for all to authenticated
         using (public.is_member(family_id)) with check (public.is_member(family_id))', t);
  end loop;
end $$;

-- ---------- Almacén privado de documentos ----------
-- Cada archivo se guarda en documents/<id de la familia>/… y solo lo ven sus miembros.

insert into storage.buckets (id, name, public)
values ('documents', 'documents', false)
on conflict (id) do nothing;

create or replace function public.is_member_path(p_name text)
returns boolean language plpgsql stable security definer set search_path = public as $$
begin
  return public.is_member(split_part(p_name, '/', 1)::uuid);
exception when others then
  return false;
end;
$$;
grant execute on function public.is_member_path(text) to authenticated;

drop policy if exists "documents: miembros leen" on storage.objects;
create policy "documents: miembros leen" on storage.objects
  for select to authenticated using (bucket_id = 'documents' and public.is_member_path(name));
drop policy if exists "documents: miembros suben" on storage.objects;
create policy "documents: miembros suben" on storage.objects
  for insert to authenticated with check (bucket_id = 'documents' and public.is_member_path(name));
drop policy if exists "documents: miembros borran" on storage.objects;
create policy "documents: miembros borran" on storage.objects
  for delete to authenticated using (bucket_id = 'documents' and public.is_member_path(name));
