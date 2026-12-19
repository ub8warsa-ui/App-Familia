-- =====================================================================
-- App Familia · ampliación 006: una persona en varias familias
-- Los avisos van a la persona (en todos sus móviles), sea cual sea la familia.
-- Requiere 005. Se puede ejecutar más de una vez.
-- =====================================================================

alter table public.push_subscriptions alter column family_id drop not null;

drop policy if exists "push: cada uno los suyos" on public.push_subscriptions;
create policy "push: cada uno los suyos" on public.push_subscriptions for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
