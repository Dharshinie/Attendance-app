
revoke execute on function public.has_role(uuid, public.app_role) from public, anon, authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.initialize_daily_attendance() from public, anon, authenticated;
create schema if not exists extensions;
-- pg_cron and pg_net stay in public on managed Supabase; leave them.
