-- 012: un solo círculo de cuidado por persona
-- Al aceptar una invitación, la persona invitada se junta con la que ya tenía cuenta.
-- Su círculo de cuidado se quedaba con la clave antigua y se creaba otro nuevo: salían dos.

-- Junta dos fichas de la misma persona en un círculo: lo que apuntaba a la repetida pasa a la buena
create or replace function public.merge_child_rows(p_from uuid, p_to uuid)
returns void language plpgsql security definer set search_path = public as $$
declare t text;
begin
  for t in
    select c.table_name from information_schema.columns c
    where c.table_schema = 'public' and c.column_name = 'child_id' and c.table_name <> 'children'
  loop
    execute format('update public.%I set child_id = $1 where child_id = $2', t) using p_to, p_from;
  end loop;
  delete from public.children where id = p_from;
end;
$$;
revoke execute on function public.merge_child_rows(uuid, uuid) from public, authenticated;

-- Pasa el círculo de cuidado de una persona a otra (o lo junta si las dos tienen)
create or replace function public.move_care_circle(p_from uuid, p_to uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  f_old uuid;
  f_new uuid;
  ch record;
  keep uuid;
begin
  select id into f_old from public.families where key = 'care:' || p_from::text;
  if f_old is null then return; end if;
  select id into f_new from public.families where key = 'care:' || p_to::text;
  if f_new is null then
    update public.families set key = 'care:' || p_to::text where id = f_old;
    update public.children set person_id = p_to where family_id = f_old and person_id = p_from;
    return;
  end if;
  -- Las dos existen: las fichas de la persona en el círculo viejo se juntan con la del nuevo
  select id into keep from public.children where family_id = f_new and person_id = p_to order by created_at limit 1;
  for ch in select id from public.children where family_id = f_old and person_id in (p_from, p_to) loop
    if keep is null then
      update public.children set person_id = p_to where id = ch.id;
    else
      perform public.merge_child_rows(ch.id, keep);
    end if;
  end loop;
  perform public.merge_circle(f_old, f_new);
end;
$$;
revoke execute on function public.move_care_circle(uuid, uuid) from public, authenticated;

-- Aceptar invitación: igual que antes, pero el círculo de cuidado pasa a la persona que queda
create or replace function public.accept_invite(p_code text, p_name text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  inv record;
  me uuid;
  target uuid;
  x uuid;
begin
  if auth.uid() is null then raise exception 'No has iniciado sesión'; end if;
  select * into inv from public.invites where code = upper(trim(p_code));
  if inv is null then raise exception 'Invitación no válida'; end if;
  select id into target from public.people where id = inv.person_id and user_id is null;
  if target is null then raise exception 'Esta invitación ya se ha usado'; end if;
  select id into me from public.people where user_id = auth.uid();
  perform set_config('app.syncing', 'on', true);

  if me is null then
    update public.people set user_id = auth.uid(), name = coalesce(nullif(trim(p_name), ''), name) where id = target;
    me := target;
  else
    -- Ya existía mi persona: las relaciones de la invitada pasan a mí
    update public.relations r set a = me where r.a = target and r.b <> me
      and not exists (select 1 from public.relations q where q.kind = r.kind and q.a = me and q.b = r.b);
    update public.relations r set b = me where r.b = target and r.a <> me
      and not exists (select 1 from public.relations q where q.kind = r.kind and q.b = me and q.a = r.a);
    perform public.move_care_circle(target, me);
    update public.children c set person_id = me where c.person_id = target
      and not exists (select 1 from public.children c2 where c2.person_id = me and c2.family_id = c.family_id);
    update public.people set needs_care = needs_care or (select needs_care from public.people where id = target) where id = me;
    delete from public.people where id = target;
  end if;
  update public.invites set used_at = now() where code = inv.code;
  perform public.sync_around(me);
  for x in select distinct case when a = me then b else a end from public.relations where a = me or b = me loop
    perform public.sync_around(x);
  end loop;
  return me;
end;
$$;
grant execute on function public.accept_invite(text, text) to authenticated;

-- Arreglo de lo que ya está repetido
do $$
declare
  r record;
  keep uuid;
  keep_child uuid;
  f record;
  ch record;
begin
  perform set_config('app.syncing', 'on', true);
  -- Personas con más de un círculo de cuidado
  for r in
    select c.person_id from public.children c join public.families fa on fa.id = c.family_id
    where fa.kind = 'care' and c.person_id is not null
    group by c.person_id having count(distinct c.family_id) > 1
  loop
    -- Se queda el que tiene su clave correcta; si no, el más antiguo
    select fa.id into keep from public.families fa join public.children c on c.family_id = fa.id
    where fa.kind = 'care' and c.person_id = r.person_id
    order by (fa.key = 'care:' || r.person_id::text) desc nulls last, fa.created_at limit 1;
    select id into keep_child from public.children where family_id = keep and person_id = r.person_id order by created_at limit 1;
    for f in
      select distinct fa.id from public.families fa join public.children c on c.family_id = fa.id
      where fa.kind = 'care' and c.person_id = r.person_id and fa.id <> keep
    loop
      for ch in select id from public.children where family_id = f.id and person_id = r.person_id loop
        perform public.merge_child_rows(ch.id, keep_child);
      end loop;
      perform public.merge_circle(f.id, keep);
    end loop;
    update public.families set key = 'care:' || r.person_id::text where id = keep;
    perform public.sync_members(keep);
  end loop;
  -- Círculos de cuidado con la clave de una persona que ya no existe
  for f in
    select fa.id, c.person_id from public.families fa join public.children c on c.family_id = fa.id
    where fa.kind = 'care' and c.person_id is not null and fa.key is distinct from 'care:' || c.person_id::text
      and not exists (select 1 from public.families o where o.key = 'care:' || c.person_id::text)
  loop
    update public.families set key = 'care:' || f.person_id::text where id = f.id;
    perform public.sync_members(f.id);
  end loop;
end;
$$;

select count(*) as circulos_de_cuidado_de_francesco from public.families where name like 'Cuidado de Francesco%';

-- Para revisar: círculos de niños cuyos «niños» están apuntados como adultos
select f.name as circulo, p.name as persona, p.is_child as es_nino,
       (select count(*) from public.events e where e.family_id = f.id) as eventos
from public.families f join public.children c on c.family_id = f.id join public.people p on p.id = c.person_id
where f.kind = 'kids' and not p.is_child;
