-- 013: quita los círculos vacíos que quedaron de pruebas antiguas
-- Solo se borran los que no tienen a nadie dentro (ni niño ni persona cuidada) y ningún dato apuntado.
do $$
declare f record; t text; n int; tiene boolean;
begin
  for f in
    select fa.id from public.families fa
    where fa.key is not null and not exists (select 1 from public.children c where c.family_id = fa.id)
  loop
    tiene := false;
    foreach t in array array['events', 'expenses', 'tasks', 'custody_changes', 'health_records', 'documents', 'messages',
                             'pets', 'care_notes', 'contacts', 'measurements', 'turn_changes'] loop
      if to_regclass('public.' || t) is not null then
        execute format('select count(*) from public.%I where family_id = $1', t) into n using f.id;
        if n > 0 then tiene := true; end if;
      end if;
    end loop;
    if not tiene then
      delete from public.families where id = f.id;
    end if;
  end loop;
end;
$$;

-- Los que siguen vacíos pero tienen algo apuntado (no se tocan): para revisar
select fa.name as circulo_vacio_con_datos from public.families fa
where not exists (select 1 from public.children c where c.family_id = fa.id);
