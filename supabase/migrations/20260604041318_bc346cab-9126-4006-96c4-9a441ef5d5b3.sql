
-- SITES
create table public.sites (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  address text,
  color text not null default '#0f766e',
  created_by uuid,
  created_at timestamptz not null default now()
);
grant select, insert, update, delete on public.sites to authenticated;
grant all on public.sites to service_role;
alter table public.sites enable row level security;
create policy "auth read sites" on public.sites for select to authenticated using (true);
create policy "auth insert sites" on public.sites for insert to authenticated with check (auth.uid() is not null);
create policy "auth update sites" on public.sites for update to authenticated using (auth.uid() is not null);
create policy "auth delete sites" on public.sites for delete to authenticated using (auth.uid() is not null);

-- WORKERS: add site + archive
alter table public.workers
  add column if not exists site_id uuid references public.sites(id) on delete set null,
  add column if not exists archived boolean not null default false,
  add column if not exists archived_at timestamptz;

create index if not exists workers_site_id_idx on public.workers(site_id);
create index if not exists workers_archived_idx on public.workers(archived);

-- WORKER DOCUMENTS
create table public.worker_documents (
  id uuid primary key default gen_random_uuid(),
  worker_id uuid not null references public.workers(id) on delete cascade,
  label text not null,
  file_path text not null,
  mime_type text,
  size_bytes bigint,
  uploaded_by uuid,
  uploaded_at timestamptz not null default now()
);
grant select, insert, update, delete on public.worker_documents to authenticated;
grant all on public.worker_documents to service_role;
alter table public.worker_documents enable row level security;
create policy "auth read worker_documents" on public.worker_documents for select to authenticated using (true);
create policy "auth insert worker_documents" on public.worker_documents for insert to authenticated with check (auth.uid() is not null);
create policy "auth update worker_documents" on public.worker_documents for update to authenticated using (auth.uid() is not null);
create policy "auth delete worker_documents" on public.worker_documents for delete to authenticated using (auth.uid() is not null);

create index if not exists worker_documents_worker_id_idx on public.worker_documents(worker_id);
