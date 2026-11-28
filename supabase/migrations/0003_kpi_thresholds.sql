-- Applied to project vyfxolqtmqvgkpxyxzuj as migration "kpi_thresholds".
-- Admin-set KPI target/threshold overrides. Readable by any user with a role; admin-only writes.
create table public.kpi_thresholds (
  kpi_id text primary key,
  target numeric not null,
  green_threshold numeric not null,
  amber_threshold numeric not null,
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid() references auth.users(id) on delete set null
);
alter table public.kpi_thresholds enable row level security;
create policy "thresholds read" on public.kpi_thresholds for select to authenticated
  using ((select private.current_app_role()) is not null);
create policy "thresholds admin insert" on public.kpi_thresholds for insert to authenticated
  with check ((select private.current_app_role()) = 'admin');
create policy "thresholds admin update" on public.kpi_thresholds for update to authenticated
  using ((select private.current_app_role()) = 'admin')
  with check ((select private.current_app_role()) = 'admin');
create policy "thresholds admin delete" on public.kpi_thresholds for delete to authenticated
  using ((select private.current_app_role()) = 'admin');
create index on public.kpi_thresholds (updated_by);
