-- 015: pantallas de cada persona más completas
--  · deberes (con fecha de entrega)
--  · citas del dentista / ortodoncia como tipo propio
--  · medicación: marcar cada toma como «hecha»

-- Deberes: un tipo más de tarea
alter table public.tasks drop constraint if exists tasks_kind_check;
alter table public.tasks add constraint tasks_kind_check check (kind in ('task', 'pack', 'homework'));

-- Dentista y ortodoncia
alter table public.events drop constraint if exists events_category_check;
alter table public.events add constraint events_category_check
  check (category in ('general', 'medico', 'dentista', 'colegio', 'extraescolar', 'cumple', 'recogida', 'vacaciones'));

-- Tomas de medicación hechas (una por medicina, día y hora)
create table if not exists public.med_log (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  record_id uuid not null references public.health_records(id) on delete cascade,
  day date not null,
  slot text not null default '' check (char_length(slot) <= 5),  -- «08:00», o vacío si no tiene hora
  done_by uuid not null default auth.uid() references auth.users(id) on delete cascade,
  done_at timestamptz not null default now(),
  unique (record_id, day, slot)
);
create index if not exists med_log_family_day on public.med_log (family_id, day);
alter table public.med_log enable row level security;
grant select, insert, delete on public.med_log to authenticated;

drop policy if exists "med_log: leer" on public.med_log;
create policy "med_log: leer" on public.med_log for select to authenticated
  using (public.member_access(family_id) in ('full', 'care', 'calendar'));
drop policy if exists "med_log: marcar" on public.med_log;
create policy "med_log: marcar" on public.med_log for insert to authenticated
  with check (public.member_access(family_id) in ('full', 'care') and done_by = auth.uid()
    and exists (select 1 from public.health_records h where h.id = record_id and h.family_id = med_log.family_id));
drop policy if exists "med_log: desmarcar" on public.med_log;
create policy "med_log: desmarcar" on public.med_log for delete to authenticated
  using (public.member_access(family_id) in ('full', 'care'));

select 'ok' as listo;
