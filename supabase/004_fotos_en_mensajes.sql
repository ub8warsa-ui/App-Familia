-- =====================================================================
-- App Familia · ampliación 004: fotos en los mensajes
-- Requiere 002 y 003. Se puede ejecutar más de una vez.
-- =====================================================================

alter table public.messages add column if not exists attachment_path text;
alter table public.messages add column if not exists attachment_mime text;

-- Un mensaje puede ser solo una foto (sin texto)
alter table public.messages drop constraint if exists messages_body_check;
alter table public.messages drop constraint if exists messages_content_check;
alter table public.messages add constraint messages_content_check
  check (char_length(body) <= 4000 and (char_length(body) > 0 or attachment_path is not null));

-- Archivos: <familia>/messages/… solo para acceso completo
create or replace function public.is_member_path(p_name text)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare acc text; folder text;
begin
  acc := public.member_access(split_part(p_name, '/', 1)::uuid);
  folder := split_part(p_name, '/', 2);
  if acc is null then return false; end if;
  if folder in ('expenses', 'messages') then return acc = 'full'; end if;
  if folder = 'pets' then return acc in ('full', 'care', 'pets'); end if;
  return acc in ('full', 'care');
exception when others then
  return false;
end;
$$;

-- Las fotos de los mensajes, igual que los mensajes, no se pueden borrar
drop policy if exists "documents: miembros borran" on storage.objects;
create policy "documents: miembros borran" on storage.objects
  for delete to authenticated
  using (bucket_id = 'documents' and public.is_member_path(name) and split_part(name, '/', 2) <> 'messages');
