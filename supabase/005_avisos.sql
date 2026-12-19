-- =====================================================================
-- App Familia · ampliación 005: avisos al móvil
-- Requiere 002, 003 y 004. Se puede ejecutar más de una vez.
-- En el archivo que se pega en Supabase, CRON_SECRET_AQUI ya va sustituido.
-- =====================================================================

-- Móviles suscritos a los avisos (uno por navegador / dispositivo)
create table if not exists public.push_subscriptions (
  endpoint text primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  family_id uuid not null references public.families(id) on delete cascade,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
alter table public.push_subscriptions enable row level security;
grant select, insert, update, delete on public.push_subscriptions to authenticated;
drop policy if exists "push: cada uno los suyos" on public.push_subscriptions;
create policy "push: cada uno los suyos" on public.push_subscriptions for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid() and public.is_member(family_id));

-- Qué avisos quiere recibir cada persona
alter table public.family_members add column if not exists notify_prefs jsonb not null
  default '{"messages": true, "expenses": true, "changes": true, "calendar": true, "reminders": true}'::jsonb;

-- Aviso diario (todos los días a las 18:00 UTC = 19:00 en invierno, 20:00 en verano en la península)
create extension if not exists pg_cron;
create extension if not exists pg_net;

do $$
begin
  if exists (select 1 from cron.job where jobname = 'avisos-diarios') then
    perform cron.unschedule('avisos-diarios');
  end if;
end $$;

select cron.schedule(
  'avisos-diarios',
  '0 18 * * *',
  $$
  select net.http_post(
    url := 'https://qgkutueakhfffvucoeju.supabase.co/functions/v1/avisos',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', 'CRON_SECRET_AQUI'),
    body := '{"type": "daily"}'::jsonb
  );
  $$
);
