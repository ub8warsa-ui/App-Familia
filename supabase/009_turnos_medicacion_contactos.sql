-- 009 · Cambios de turno, medicación por horas, contactos, mediciones y papeles para todo tipo de familia
-- Se puede ejecutar varias veces sin problema.

-- ---------- Papeles para todo tipo de familia ----------
-- Texto libre que se muestra en lugar de «mamá/papá» (dos mamás, dos papás, abuela que es tutora…)
alter table public.family_members add column if not exists label text;
alter table public.family_members drop constraint if exists family_members_label_check;
alter table public.family_members add constraint family_members_label_check check (label is null or char_length(label) <= 30);

-- Quien se une como «familiar que cuida» o tutor/a tiene acceso completo; «otro» empieza con solo calendario
create or replace function public.join_family(p_code text, p_display_name text, p_role text)
returns uuid language plpgsql security definer set search_path = public as $$
declare fid uuid; v_label text;
begin
  if auth.uid() is null then raise exception 'No has iniciado sesión'; end if;
  if p_role not in ('mama', 'papa', 'cuida', 'otro') then raise exception 'Papel no válido'; end if;
  select id into fid from public.families where join_code = upper(trim(p_code));
  if fid is null then raise exception 'Código no válido'; end if;
  -- Dos mamás o dos papás: la segunda ocupa el otro lado de la custodia, pero se sigue llamando como eligió
  if p_role in ('mama', 'papa')
     and exists (select 1 from public.family_members where family_id = fid and role = p_role and user_id <> auth.uid()) then
    v_label := case p_role when 'mama' then 'Mamá' else 'Papá' end;
    p_role := case p_role when 'mama' then 'papa' else 'mama' end;
  end if;
  insert into public.family_members (family_id, user_id, display_name, role, access, label)
  values (fid, auth.uid(), p_display_name, p_role, case when p_role = 'otro' then 'calendar' else 'full' end, v_label)
  on conflict (family_id, user_id) do update set display_name = excluded.display_name;
  return fid;
end;
$$;

-- ---------- Cambios de turno (cuidado de un mayor) ----------
create table if not exists public.turn_changes (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  start_date date not null,
  end_date date not null,
  covered_by uuid not null references auth.users(id) on delete cascade,  -- quién hace el turno esos días
  reason text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  requested_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  check (end_date >= start_date)
);
create index if not exists turn_changes_family on public.turn_changes (family_id, start_date);
alter table public.turn_changes enable row level security;
grant select, insert, update, delete on public.turn_changes to authenticated;

drop policy if exists "turn_changes: leer" on public.turn_changes;
create policy "turn_changes: leer" on public.turn_changes for select to authenticated
  using (public.member_access(family_id) in ('full', 'care', 'calendar'));
drop policy if exists "turn_changes: escribir" on public.turn_changes;
create policy "turn_changes: escribir" on public.turn_changes for all to authenticated
  using (public.is_parent(family_id)) with check (public.is_parent(family_id));

-- ---------- Medicación por horas ----------
alter table public.health_records add column if not exists times text[];  -- ej. {08:00,20:00}

-- ---------- Teléfonos importantes ----------
create table if not exists public.contacts (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  kind text not null default 'otro' check (kind in ('medico', 'urgencias', 'cuidadora', 'farmacia', 'colegio', 'familia', 'otro')),
  phone text,
  notes text,
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now()
);
create index if not exists contacts_family on public.contacts (family_id);
alter table public.contacts enable row level security;
grant select, insert, update, delete on public.contacts to authenticated;

-- Todos los que ven el calendario pueden ver los teléfonos (son útiles en una urgencia)
drop policy if exists "contacts: leer" on public.contacts;
create policy "contacts: leer" on public.contacts for select to authenticated
  using (public.member_access(family_id) in ('full', 'care', 'calendar'));
drop policy if exists "contacts: escribir" on public.contacts;
create policy "contacts: escribir" on public.contacts for all to authenticated
  using (public.member_access(family_id) in ('full', 'care')) with check (public.member_access(family_id) in ('full', 'care'));

-- ---------- Mediciones (tensión, azúcar, peso, temperatura) ----------
create table if not exists public.measurements (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  child_id uuid not null references public.children(id) on delete cascade,
  kind text not null check (kind in ('tension', 'glucosa', 'peso', 'temperatura', 'saturacion')),
  value text not null check (char_length(value) between 1 and 20),
  measured_at timestamptz not null default now(),
  notes text,
  author uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now()
);
create index if not exists measurements_child on public.measurements (child_id, kind, measured_at desc);
alter table public.measurements enable row level security;
grant select, insert, delete on public.measurements to authenticated;

drop policy if exists "measurements: leer" on public.measurements;
create policy "measurements: leer" on public.measurements for select to authenticated
  using (public.member_access(family_id) in ('full', 'care'));
drop policy if exists "measurements: escribir" on public.measurements;
create policy "measurements: escribir" on public.measurements for insert to authenticated
  with check (author = auth.uid() and public.member_access(family_id) in ('full', 'care'));
drop policy if exists "measurements: borrar lo suyo" on public.measurements;
create policy "measurements: borrar lo suyo" on public.measurements for delete to authenticated
  using (author = auth.uid());

-- ---------- Aviso de medicación cada 15 minutos ----------
-- Llama a la función «avisos» para que avise de las tomas de los próximos 15 minutos
do $$
begin
  if exists (select 1 from cron.job where jobname = 'avisos-medicacion') then
    perform cron.unschedule('avisos-medicacion');
  end if;
end $$;

select cron.schedule(
  'avisos-medicacion',
  '*/15 * * * *',
  $$
  select net.http_post(
    url := 'https://qgkutueakhfffvucoeju.supabase.co/functions/v1/avisos',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', 'CRON_SECRET_AQUI'),
    body := '{"type": "meds"}'::jsonb
  );
  $$
);
