-- 011 · Actividades de temporada: horario distinto cada día, lugar y cambios de un solo día
-- Se puede ejecutar varias veces sin problema.

-- Horario por día de la semana: {"2":{"time":"17:30","end":"18:30"},"4":{"time":"17:00","end":"19:00"}}
alter table public.events add column if not exists repeat_times jsonb;
-- Dónde es (pabellón, campo, dirección…)
alter table public.events add column if not exists location text;
alter table public.events drop constraint if exists events_location_check;
alter table public.events add constraint events_location_check check (location is null or char_length(location) <= 200);
-- Cambios de un solo día: {"2027-01-12":{"cancel":true}} o {"2027-01-14":{"time":"18:00","end":"19:30","location":"…","note":"…"}}
alter table public.events add column if not exists exceptions jsonb;
-- Para no duplicar al importar el mismo calendario del club dos veces
alter table public.events add column if not exists source_uid text;
drop index if exists public.events_family_source_uid;
create unique index if not exists events_family_source_uid on public.events (family_id, source_uid);
