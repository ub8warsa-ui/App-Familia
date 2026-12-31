-- 014: hermanos que aún no usan la app también entran en los turnos de cuidado
-- (los hijos de la persona cuidada sin cuenta: se apuntan por su persona, no por su usuario)

-- Un turno cambiado puede cubrirlo alguien sin cuenta
alter table public.turn_changes drop constraint if exists turn_changes_covered_by_fkey;

-- Quién más puede cuidar en un círculo de cuidado: los hijos de la persona cuidada que no tienen cuenta
create or replace function public.care_helpers(fam uuid)
returns table (id uuid, name text)
language sql stable security definer set search_path = public as $$
  select distinct p.id, p.name
  from public.families f
  join public.children c on c.family_id = f.id and c.person_id is not null
  join public.relations r on r.kind = 'parent' and r.a = c.person_id
  join public.people p on p.id = r.b and p.user_id is null and not p.is_child
  where f.id = fam and f.kind = 'care'
    and (auth.uid() is null or public.member_access(fam) is not null)
  order by p.name;
$$;
revoke execute on function public.care_helpers(uuid) from public, anon;
grant execute on function public.care_helpers(uuid) to authenticated, service_role;

select count(*) as hermanos_sin_app from public.families f, lateral public.care_helpers(f.id) h where f.kind = 'care';
