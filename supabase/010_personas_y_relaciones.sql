-- 010 · Personas y relaciones
-- Cada persona existe una sola vez; se guardan sus relaciones (padre/madre de, pareja, hermano, otra).
-- Los círculos (lo que antes eran «familias») se calculan solos a partir de las relaciones.
-- Se puede ejecutar varias veces sin problema.

-- =====================================================================
-- Tablas
-- =====================================================================

create table if not exists public.people (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users(id) on delete set null,   -- vacío = no usa la app (niños, mayores)
  name text not null check (char_length(name) between 1 and 60),
  birthdate date,
  needs_care boolean not null default false,
  is_child boolean not null default false,   -- se organiza en el círculo de sus padres (aunque crezca)
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now()
);

alter table public.people add column if not exists is_child boolean not null default false;

create table if not exists public.relations (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('parent', 'partner', 'sibling', 'other')),
  a uuid not null references public.people(id) on delete cascade,  -- parent: a es padre/madre de b
  b uuid not null references public.people(id) on delete cascade,  -- other: a es la tía/niñera… de b
  word text check (word is null or char_length(word) <= 20),       -- parent: cómo le llama (mamá, papá…)
  status text check (status is null or status in ('together', 'separated')),  -- partner
  label text check (label is null or char_length(label) <= 30),    -- other: tía, niñera, cuidadora…
  access text check (access is null or access in ('full', 'care', 'calendar', 'pets')),  -- other
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  unique (kind, a, b),
  check (a <> b)
);
create index if not exists relations_a on public.relations (a);
create index if not exists relations_b on public.relations (b);

create table if not exists public.invites (
  code text primary key default upper(substr(md5(random()::text || clock_timestamp()::text), 1, 8)),
  person_id uuid not null references public.people(id) on delete cascade,
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  used_at timestamptz
);

-- Los círculos reutilizan las familias: clave única calculada y nombre automático
alter table public.families add column if not exists key text unique;
alter table public.families add column if not exists auto_name boolean not null default true;
alter table public.children add column if not exists person_id uuid references public.people(id) on delete cascade;
create unique index if not exists children_family_person on public.children (family_id, person_id) where person_id is not null;
alter table public.family_members add column if not exists auto boolean not null default false;

-- =====================================================================
-- Quién ve y quién gestiona a cada persona
-- =====================================================================

create or replace function public.my_person()
returns uuid language sql stable security definer set search_path = public as $$
  select id from public.people where user_id = auth.uid();
$$;

-- Gestiona a una persona: ella misma, o si no tiene cuenta, quien la creó, sus padres o sus hijos
create or replace function public.can_manage_person(p uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.people x
    where x.id = p and (
      x.user_id = auth.uid()
      or (x.user_id is null and (
        x.created_by = auth.uid()
        or exists (select 1 from public.relations r where r.kind = 'parent' and r.a = public.my_person() and r.b = x.id)
        or exists (select 1 from public.relations r where r.kind = 'parent' and r.b = public.my_person() and r.a = x.id)
      ))
    )
  );
$$;

-- Ve a una persona: la gestiona, tiene relación directa con ella o comparten círculo
create or replace function public.can_see_person(p uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.can_manage_person(p)
    or exists (select 1 from public.relations r where (r.a = p and r.b = public.my_person()) or (r.b = p and r.a = public.my_person()))
    or exists (select 1 from public.children c where c.person_id = p and public.is_member(c.family_id))
    or exists (
      select 1 from public.people x join public.family_members m on m.user_id = x.user_id
      where x.id = p and public.is_member(m.family_id)
    );
$$;

-- Puede enlazar a una persona en una relación: la gestiona, es él mismo o es su padre/madre
-- (así un hijo puede apuntar a sus hermanos como hijos de su padre, aunque el padre tenga cuenta)
create or replace function public.can_link_person(p uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.can_manage_person(p)
    or p = public.my_person()
    or exists (select 1 from public.relations r where r.kind = 'parent' and r.a = p and r.b = public.my_person());
$$;

grant execute on function public.my_person() to authenticated;
grant execute on function public.can_link_person(uuid) to authenticated;
grant execute on function public.can_manage_person(uuid) to authenticated;
grant execute on function public.can_see_person(uuid) to authenticated;

alter table public.people enable row level security;
alter table public.relations enable row level security;
alter table public.invites enable row level security;
grant select on public.people to authenticated;
grant select on public.relations to authenticated;
grant select on public.invites to authenticated;

drop policy if exists "people: ver" on public.people;
create policy "people: ver" on public.people for select to authenticated using (public.can_see_person(id));
drop policy if exists "relations: ver" on public.relations;
create policy "relations: ver" on public.relations for select to authenticated
  using (public.can_see_person(a) or public.can_see_person(b));
drop policy if exists "invites: ver las mías" on public.invites;
create policy "invites: ver las mías" on public.invites for select to authenticated using (created_by = auth.uid());

-- La sincronización automática puede cambiar papeles y permisos aunque quien la dispare no sea padre/madre
create or replace function public.guard_member_update()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce(current_setting('app.syncing', true), '') = 'on' then return new; end if;
  if (new.access is distinct from old.access or new.role is distinct from old.role)
     and not public.is_parent(old.family_id) then
    raise exception 'Solo los padres pueden cambiar permisos';
  end if;
  return new;
end;
$$;

-- =====================================================================
-- Círculos automáticos
-- =====================================================================

-- Pasa todos los datos de un círculo a otro (cuando dos se juntan) y borra el vacío
create or replace function public.merge_circle(p_from uuid, p_to uuid)
returns void language plpgsql security definer set search_path = public as $$
declare t text;
begin
  foreach t in array array['events', 'expenses', 'tasks', 'custody_changes', 'health_records', 'documents', 'messages',
                           'pets', 'care_notes', 'contacts', 'measurements', 'turn_changes', 'children'] loop
    if to_regclass('public.' || t) is not null then
      execute format('update public.%I set family_id = $1 where family_id = $2', t) using p_to, p_from;
    end if;
  end loop;
  -- Las personas añadidas a mano pasan también (si no estaban ya)
  insert into public.family_members (family_id, user_id, display_name, role, access, label, auto)
  select p_to, user_id, display_name, role, access, label, false from public.family_members
  where family_id = p_from and not auto
  on conflict (family_id, user_id) do nothing;
  delete from public.families where id = p_from;
end;
$$;

-- Recalcula quién está en un círculo a partir de las relaciones
create or replace function public.sync_members(fam uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  f record;
  r record;
  slot text;
  taken text[] := '{}';
begin
  select * into f from public.families where id = fam;
  if f is null or f.key is null then return; end if;
  perform set_config('app.syncing', 'on', true);

  if to_regclass('pg_temp._want') is null then
    create temp table _want (user_id uuid primary key, name text, role text, access text, label text, related uuid, rank int) on commit drop;
  end if;
  truncate _want;  -- Supabase no deja DELETE sin WHERE

  if f.kind = 'kids' then
    -- Padres y madres de los niños del círculo: acceso completo
    for r in
      select pp.id, pp.user_id, pp.name, min(rel.word) as word, min(rel.created_at) as since
      from public.children c
      join public.relations rel on rel.kind = 'parent' and rel.b = c.person_id
      join public.people pp on pp.id = rel.a
      where c.family_id = fam
      group by pp.id, pp.user_id, pp.name
      order by since
    loop
      -- Lado de la custodia: por la palabra (mamá/papá); si se repite, el otro lado y se conserva la palabra
      slot := case when r.word ilike 'pap%' then 'papa' else 'mama' end;
      if slot = any(taken) then slot := case slot when 'mama' then 'papa' else 'mama' end; end if;
      taken := taken || slot;
      if r.user_id is not null then
        insert into _want values (r.user_id, r.name, slot, 'full',
          case when r.word is null or (slot = 'mama' and r.word ilike 'mam%') or (slot = 'papa' and r.word ilike 'pap%') then null
               else initcap(r.word) end, null, 1)
        on conflict (user_id) do nothing;
      end if;
    end loop;
    -- Abuelos (padres de los padres): solo calendario, agrupados por su hijo/a
    insert into _want
    select distinct on (gp.user_id) gp.user_id, gp.name, 'otro', 'calendar', null, par.user_id, 2
    from public.children c
    join public.relations r1 on r1.kind = 'parent' and r1.b = c.person_id
    join public.people par on par.id = r1.a
    join public.relations r2 on r2.kind = 'parent' and r2.b = par.id
    join public.people gp on gp.id = r2.a
    where c.family_id = fam and gp.user_id is not null
    on conflict (user_id) do nothing;
  else
    -- La propia persona cuidada, si usa la app, ve su calendario
    insert into _want
    select p.user_id, p.name, 'otro', 'calendar', null, null, 0
    from public.children c join public.people p on p.id = c.person_id
    where c.family_id = fam and p.user_id is not null
    on conflict (user_id) do nothing;
    -- Cuidado de un mayor: sus hijos cuidan; los nietos ven el calendario
    insert into _want
    select distinct on (ch.user_id) ch.user_id, ch.name, 'cuida', 'full', null, null, 1
    from public.children c
    join public.relations r1 on r1.kind = 'parent' and r1.a = c.person_id
    join public.people ch on ch.id = r1.b
    where c.family_id = fam and ch.user_id is not null
    on conflict (user_id) do nothing;
    insert into _want
    select distinct on (gc.user_id) gc.user_id, gc.name, 'otro', 'calendar', null, ch.user_id, 2
    from public.children c
    join public.relations r1 on r1.kind = 'parent' and r1.a = c.person_id
    join public.people ch on ch.id = r1.b
    join public.relations r2 on r2.kind = 'parent' and r2.a = ch.id
    join public.people gc on gc.id = r2.b
    where c.family_id = fam and gc.user_id is not null
    on conflict (user_id) do nothing;
  end if;

  -- Otras relaciones (tía, niñera, cuidadora…) con lo que pueden ver
  insert into _want
  select distinct on (o.user_id) o.user_id, o.name, 'otro', coalesce(rel.access, 'calendar'), rel.label, null, 3
  from public.children c
  join public.relations rel on rel.kind = 'other' and rel.b = c.person_id
  join public.people o on o.id = rel.a
  where c.family_id = fam and o.user_id is not null
  on conflict (user_id) do nothing;

  -- Nuevos: se añaden. Existentes: nombre y papel al día; el permiso elegido se respeta (los padres siempre todo)
  insert into public.family_members (family_id, user_id, display_name, role, access, label, related_to, auto)
  select fam, w.user_id, w.name, w.role, w.access, w.label, w.related, true from _want w
  on conflict (family_id, user_id) do update
    set display_name = excluded.display_name,
        role = case when public.family_members.auto then excluded.role else public.family_members.role end,
        label = case when public.family_members.auto then excluded.label else public.family_members.label end,
        related_to = coalesce(excluded.related_to, public.family_members.related_to),
        access = case when excluded.role <> 'otro' then 'full' else public.family_members.access end,
        auto = true;

  -- Automáticos que ya no tienen relación: fuera (los añadidos a mano se quedan)
  delete from public.family_members m
  where m.family_id = fam and m.auto and not exists (select 1 from _want w where w.user_id = m.user_id);

  -- Nombre automático del círculo: sus niños, o «Cuidado de …»
  if f.auto_name then
    update public.families set name = coalesce((
      select case when f.kind = 'care' then 'Cuidado de ' || string_agg(p.name, ' y ')
                  else string_agg(p.name, ' y ' order by p.birthdate nulls last, p.name) end
      from public.children c join public.people p on p.id = c.person_id where c.family_id = fam), name)
    where id = fam;
  end if;
end;
$$;

-- Coloca a una persona en sus círculos (como niño de sus padres y, si lo necesita, en su círculo de cuidado)
create or replace function public.sync_person(p uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  per record;
  pkey text;
  cur uuid;
  target uuid;
  same boolean;
  care_fam uuid;
  fam_ids uuid[];
  x uuid;
begin
  select * into per from public.people where id = p;
  if per is null then return; end if;
  perform set_config('app.syncing', 'on', true);

  -- ---- Como hijo/a (solo los que se organizan como niños): el círculo de sus padres ----
  select case when per.is_child then 'kids:' end || string_agg(a::text, ':' order by a::text) into pkey
  from public.relations where kind = 'parent' and b = p;

  select c.family_id into cur from public.children c join public.families f on f.id = c.family_id
  where c.person_id = p and f.kind = 'kids' and f.key is not null limit 1;

  if pkey is not null then
    select id into target from public.families where key = pkey;
    if cur is not null and target is null then
      -- Si todos los niños de su círculo tienen los mismos padres, el círculo solo cambia de clave
      select bool_and(coalesce((select 'kids:' || string_agg(r.a::text, ':' order by r.a::text)
                                from public.relations r where r.kind = 'parent' and r.b = c.person_id), '') = pkey)
      into same from public.children c where c.family_id = cur and c.person_id is not null;
      if same then
        update public.families set key = pkey where id = cur;
        target := cur;
      end if;
    end if;
    if target is null then
      insert into public.families (name, kind, custody_type, key, created_by)
      values (per.name, 'kids', 'none', pkey, coalesce(auth.uid(), per.created_by))
      returning id into target;
    end if;
    if cur is null then
      insert into public.children (family_id, name, birthdate, person_id) values (target, per.name, per.birthdate, p)
      on conflict do nothing;
    elsif cur <> target then
      update public.children set family_id = target where family_id = cur and person_id = p;
      -- Si el círculo antiguo se queda sin niños, sus datos pasan al nuevo
      if not exists (select 1 from public.children where family_id = cur) then
        perform public.merge_circle(cur, target);
      else
        perform public.sync_members(cur);
      end if;
    end if;
    perform public.sync_members(target);
  end if;

  -- ---- Si necesita cuidados: su círculo de cuidado ----
  if per.needs_care then
    select id into care_fam from public.families where key = 'care:' || p::text;
    if care_fam is null then
      insert into public.families (name, kind, custody_type, key, care_turn_days, care_anchor, created_by)
      values ('Cuidado de ' || per.name, 'care', 'none', 'care:' || p::text, 7,
              (date_trunc('week', now() at time zone 'Europe/Madrid'))::date, coalesce(auth.uid(), per.created_by))
      returning id into care_fam;
      insert into public.children (family_id, name, birthdate, person_id) values (care_fam, per.name, per.birthdate, p);
    end if;
    perform public.sync_members(care_fam);
  end if;

  -- Nombre al día en sus fichas
  update public.children set name = per.name where person_id = p and name is distinct from per.name;

  -- Círculos de otros donde sale esta persona (como padre, abuelo, tía, hijo que cuida…)
  select array_agg(distinct c.family_id) into fam_ids
  from public.children c
  where c.person_id in (
    select b from public.relations where a = p
    union select r2.b from public.relations r1 join public.relations r2 on r2.kind = 'parent' and r2.a = r1.b
          where r1.kind = 'parent' and r1.a = p
    union select a from public.relations where kind = 'parent' and b = p
    union select r2.a from public.relations r1 join public.relations r2 on r2.kind = 'parent' and r2.b = r1.a
          where r1.kind = 'parent' and r1.b = p
  );
  if fam_ids is not null then
    foreach x in array fam_ids loop perform public.sync_members(x); end loop;
  end if;
end;
$$;

-- Recalcula a una persona y a su entorno cercano (hijos, nietos, padres)
create or replace function public.sync_around(p uuid)
returns void language plpgsql security definer set search_path = public as $$
declare x uuid;
begin
  if p is null then return; end if;
  perform public.sync_person(p);
  for x in
    select b from public.relations where kind = 'parent' and a = p
    union select r2.b from public.relations r1 join public.relations r2 on r2.kind = 'parent' and r2.a = r1.b
          where r1.kind = 'parent' and r1.a = p
    union select a from public.relations where kind = 'parent' and b = p
  loop
    perform public.sync_person(x);
  end loop;
end;
$$;

-- =====================================================================
-- Funciones que usa la app
-- =====================================================================

-- Mi persona (la crea la primera vez)
create or replace function public.ensure_me(p_name text)
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid;
begin
  if auth.uid() is null then raise exception 'No has iniciado sesión'; end if;
  select id into me from public.people where user_id = auth.uid();
  if me is null then
    insert into public.people (user_id, name, created_by) values (auth.uid(), trim(p_name), auth.uid()) returning id into me;
  elsif coalesce(trim(p_name), '') <> '' then
    update public.people set name = trim(p_name) where id = me;
    update public.family_members set display_name = trim(p_name) where user_id = auth.uid();
  end if;
  return me;
end;
$$;

-- Añadir una persona nueva (sin cuenta todavía)
drop function if exists public.create_person(text, date);
create or replace function public.create_person(p_name text, p_birthdate date default null, p_is_child boolean default false)
returns uuid language plpgsql security definer set search_path = public as $$
declare pid uuid;
begin
  if public.my_person() is null then raise exception 'Primero di cómo te llamas'; end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'Escribe un nombre'; end if;
  insert into public.people (name, birthdate, is_child, created_by) values (trim(p_name), p_birthdate, coalesce(p_is_child, false), auth.uid())
  returning id into pid;
  return pid;
end;
$$;

-- Crear una relación (quien la crea tiene que gestionar a una de las dos personas)
create or replace function public.add_relation(
  p_kind text, p_a uuid, p_b uuid,
  p_word text default null, p_status text default null, p_label text default null, p_access text default null
) returns uuid language plpgsql security definer set search_path = public as $$
declare rid uuid;
begin
  -- Las dos personas tienen que estar a tu alcance (tú, alguien que gestionas o tu padre/madre)
  if not (public.can_link_person(p_a) and public.can_link_person(p_b)) then
    raise exception 'No puedes cambiar las relaciones de estas personas';
  end if;
  if p_kind = 'parent' and (select count(*) from public.relations where kind = 'parent' and b = p_b and a <> p_a) >= 2 then
    raise exception 'Ya tiene dos progenitores apuntados';
  end if;
  insert into public.relations (kind, a, b, word, status, label, access)
  values (p_kind, p_a, p_b, nullif(trim(p_word), ''), case when p_kind = 'partner' then coalesce(p_status, 'together') end,
          nullif(trim(p_label), ''), case when p_kind = 'other' then coalesce(p_access, 'calendar') end)
  on conflict (kind, a, b) do update
    set word = excluded.word, status = excluded.status, label = excluded.label, access = excluded.access
  returning id into rid;
  perform public.sync_around(p_a);
  perform public.sync_around(p_b);
  return rid;
end;
$$;

create or replace function public.remove_relation(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare r record;
begin
  select * into r from public.relations where id = p_id;
  if r is null then return; end if;
  if not (public.can_manage_person(r.a) or public.can_manage_person(r.b)) then
    raise exception 'No puedes cambiar esta relación';
  end if;
  delete from public.relations where id = p_id;
  perform public.sync_around(r.a);
  perform public.sync_around(r.b);
end;
$$;

-- Pareja ↔ expareja
create or replace function public.set_partner_status(p_id uuid, p_status text)
returns void language plpgsql security definer set search_path = public as $$
declare r record;
begin
  select * into r from public.relations where id = p_id and kind = 'partner';
  if r is null then raise exception 'No encontrada'; end if;
  if not (public.can_manage_person(r.a) or public.can_manage_person(r.b)) then raise exception 'No puedes cambiar esta relación'; end if;
  update public.relations set status = p_status where id = p_id;
end;
$$;

-- Marcar que alguien necesita cuidados (crea su círculo de cuidado). Lo pueden hacer sus hijos
create or replace function public.set_needs_care(p_person uuid, p_value boolean)
returns uuid language plpgsql security definer set search_path = public as $$
begin
  if not (public.can_manage_person(p_person) or exists (
    select 1 from public.relations where kind = 'parent' and a = p_person and b = public.my_person())) then
    raise exception 'No puedes cambiar esto';
  end if;
  update public.people set needs_care = p_value where id = p_person;
  perform public.sync_person(p_person);
  return (select id from public.families where key = 'care:' || p_person::text);
end;
$$;

-- Cambiar nombre o fecha de nacimiento
create or replace function public.update_person(p_person uuid, p_name text, p_birthdate date)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.can_manage_person(p_person) then raise exception 'No puedes cambiar a esta persona'; end if;
  update public.people set name = trim(p_name), birthdate = p_birthdate where id = p_person;
  update public.children set birthdate = p_birthdate where person_id = p_person;
  update public.family_members m set display_name = trim(p_name)
    from public.people x where x.id = p_person and x.user_id = m.user_id;
  perform public.sync_around(p_person);
end;
$$;

-- Borrar una persona sin cuenta (sus fichas se borran con ella)
create or replace function public.delete_person(p_person uuid)
returns void language plpgsql security definer set search_path = public as $$
declare rel uuid[]; x uuid;
begin
  if not public.can_manage_person(p_person) or (select user_id from public.people where id = p_person) is not null then
    raise exception 'Solo se pueden borrar personas que no usan la app';
  end if;
  select array_agg(distinct y) into rel
  from (select a y from public.relations where b = p_person union select b from public.relations where a = p_person) s;
  delete from public.people where id = p_person;
  if rel is not null then
    foreach x in array rel loop perform public.sync_around(x); end loop;
  end if;
end;
$$;

-- Invitar a alguien a ocupar «su» persona (por ejemplo, Irene, madre de Valentina)
create or replace function public.create_invite(p_person uuid)
returns text language plpgsql security definer set search_path = public as $$
declare c text;
begin
  if not public.can_manage_person(p_person) then raise exception 'No puedes invitar a esta persona'; end if;
  if (select user_id from public.people where id = p_person) is not null then raise exception 'Ya usa la app'; end if;
  select code into c from public.invites where person_id = p_person and used_at is null and created_by = auth.uid() limit 1;
  if c is null then insert into public.invites (person_id) values (p_person) returning code into c; end if;
  return c;
end;
$$;

-- Lo que ve quien abre la invitación: quién le invita y cómo le ha apuntado
create or replace function public.invite_info(p_code text)
returns json language sql stable security definer set search_path = public as $$
  select json_build_object(
    'name', p.name,
    'by', coalesce((select name from public.people where user_id = i.created_by), 'Alguien'),
    'used', i.used_at is not null or p.user_id is not null,
    'relations', coalesce((
      select json_agg(case
        when r.kind = 'parent' and r.a = p.id then coalesce(r.word, 'padre/madre') || ' de ' || o.name
        when r.kind = 'parent' then 'hijo/a de ' || o.name
        when r.kind = 'partner' then (case when r.status = 'separated' then 'expareja de ' else 'pareja de ' end) || o.name
        when r.kind = 'sibling' then 'hermano/a de ' || o.name
        when r.a = p.id then coalesce(r.label, 'relación con') || ' de ' || o.name
        else 'relación con ' || o.name end)
      from public.relations r join public.people o on o.id = case when r.a = p.id then r.b else r.a end
      where r.a = p.id or r.b = p.id), '[]'::json)
  )
  from public.invites i join public.people p on p.id = i.person_id
  where i.code = upper(trim(p_code));
$$;

-- Aceptar: la persona pasa a ser yo (si ya tenía mi persona, se juntan)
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

grant execute on function public.ensure_me(text) to authenticated;
grant execute on function public.create_person(text, date, boolean) to authenticated;
grant execute on function public.add_relation(text, uuid, uuid, text, text, text, text) to authenticated;
grant execute on function public.remove_relation(uuid) to authenticated;
grant execute on function public.set_partner_status(uuid, text) to authenticated;
grant execute on function public.set_needs_care(uuid, boolean) to authenticated;
grant execute on function public.update_person(uuid, text, date) to authenticated;
grant execute on function public.delete_person(uuid) to authenticated;
grant execute on function public.create_invite(uuid) to authenticated;
grant execute on function public.invite_info(text) to authenticated;
grant execute on function public.accept_invite(text, text) to authenticated;
-- Las de sincronizar son internas
revoke execute on function public.sync_members(uuid) from public, authenticated;
revoke execute on function public.sync_person(uuid) from public, authenticated;
revoke execute on function public.sync_around(uuid) from public, authenticated;
revoke execute on function public.merge_circle(uuid, uuid) from public, authenticated;
