-- =====================================================================
-- App Familia · ampliación 007: vista de abuelos y agenda del día
-- Requiere 002–006. Se puede ejecutar más de una vez.
-- =====================================================================

-- De quién es familiar cada persona «otro» (p. ej. el abuelo, de Umberto)
alter table public.family_members add column if not exists related_to uuid references auth.users(id) on delete set null;

-- De quién es hijo/a cada niño (para familias reconstituidas)
alter table public.children add column if not exists parent_side text not null default 'both';
alter table public.children drop constraint if exists children_parent_side_check;
alter table public.children add constraint children_parent_side_check check (parent_side in ('both', 'mama', 'papa'));

-- Horario del cole: {"1": {"out": "14:00", "pickup": "Abuela"}, …} (1 = lunes … 5 = viernes)
alter table public.children add column if not exists school_schedule jsonb;

-- Logística y repetición de los eventos
alter table public.events add column if not exists end_time text;
alter table public.events add column if not exists pickup_by text;          -- quién lo recoge al terminar
alter table public.events add column if not exists return_to text;          -- 'mama', 'papa', 'guardian' o texto libre
alter table public.events add column if not exists repeat_weekdays int[];   -- 1 = lunes … 7 = domingo
alter table public.events add column if not exists repeat_until date;
