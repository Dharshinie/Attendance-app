
-- Enums
create type public.app_role as enum ('admin', 'supervisor');
create type public.attendance_status as enum ('present', 'absent', 'half_day', 'unmarked');

-- Profiles
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  created_at timestamptz not null default now()
);
grant select, insert, update on public.profiles to authenticated;
grant all on public.profiles to service_role;
alter table public.profiles enable row level security;
create policy "own profile read" on public.profiles for select to authenticated using (auth.uid() = id);
create policy "own profile insert" on public.profiles for insert to authenticated with check (auth.uid() = id);
create policy "own profile update" on public.profiles for update to authenticated using (auth.uid() = id);

-- User roles
create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null,
  unique (user_id, role)
);
grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;

create policy "read own roles" on public.user_roles for select to authenticated using (user_id = auth.uid());
create policy "admins manage roles" on public.user_roles for all to authenticated
  using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));

-- Workers
create table public.workers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text,
  daily_wage numeric(10,2) not null default 0,
  active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
grant select, insert, update, delete on public.workers to authenticated;
grant all on public.workers to service_role;
alter table public.workers enable row level security;
create policy "auth read workers" on public.workers for select to authenticated using (true);
create policy "auth insert workers" on public.workers for insert to authenticated with check (auth.uid() is not null);
create policy "auth update workers" on public.workers for update to authenticated using (auth.uid() is not null);
create policy "auth delete workers" on public.workers for delete to authenticated using (auth.uid() is not null);

-- Attendance
create table public.attendance_logs (
  id uuid primary key default gen_random_uuid(),
  worker_id uuid not null references public.workers(id) on delete cascade,
  log_date date not null,
  status public.attendance_status not null default 'unmarked',
  logged_by uuid references auth.users(id) on delete set null,
  logged_at timestamptz not null default now(),
  unique (worker_id, log_date)
);
create index attendance_logs_date_idx on public.attendance_logs(log_date);
grant select, insert, update, delete on public.attendance_logs to authenticated;
grant all on public.attendance_logs to service_role;
alter table public.attendance_logs enable row level security;
create policy "auth read attendance" on public.attendance_logs for select to authenticated using (true);
create policy "auth write attendance" on public.attendance_logs for insert to authenticated with check (auth.uid() is not null);
create policy "auth update attendance" on public.attendance_logs for update to authenticated using (auth.uid() is not null);
create policy "auth delete attendance" on public.attendance_logs for delete to authenticated using (auth.uid() is not null);

-- Advances
create table public.advances (
  id uuid primary key default gen_random_uuid(),
  worker_id uuid not null references public.workers(id) on delete cascade,
  amount numeric(10,2) not null check (amount > 0),
  note text,
  given_at date not null default current_date,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index advances_worker_date_idx on public.advances(worker_id, given_at);
grant select, insert, update, delete on public.advances to authenticated;
grant all on public.advances to service_role;
alter table public.advances enable row level security;
create policy "auth read advances" on public.advances for select to authenticated using (true);
create policy "auth insert advances" on public.advances for insert to authenticated with check (auth.uid() is not null);
create policy "auth update advances" on public.advances for update to authenticated using (auth.uid() is not null);
create policy "auth delete advances" on public.advances for delete to authenticated using (auth.uid() is not null);

-- Auto-create profile + assign supervisor role on signup
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', new.email))
  on conflict (id) do nothing;
  insert into public.user_roles (user_id, role)
  values (new.id, 'supervisor')
  on conflict do nothing;
  return new;
end;
$$;
create trigger on_auth_user_created
  after insert on auth.users for each row execute function public.handle_new_user();

-- Daily initialization function: insert unmarked rows for all active workers for today
create or replace function public.initialize_daily_attendance()
returns void language plpgsql security definer set search_path = public as $$
begin
  insert into public.attendance_logs (worker_id, log_date, status)
  select w.id, current_date, 'unmarked'
  from public.workers w
  where w.active = true
  on conflict (worker_id, log_date) do nothing;
end;
$$;

create extension if not exists pg_cron;
create extension if not exists pg_net;
