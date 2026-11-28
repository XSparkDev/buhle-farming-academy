-- Applied to project vyfxolqtmqvgkpxyxzuj as migration "department_figures_and_new_actions".
--
-- 1. Figures for the KPIs of departments that had no data-entry form (Operations,
--    Commercial Farming, Marketing, Alumni). One row per KPI per period. Everyone with a
--    role can read them (they are department-level totals, no personal data); only that
--    department (or an admin) can add, change or delete them.
-- 2. Corrective actions can now be raised from the app: a department role for its own
--    department, executive/admin for any. New actions always start as Open; after that
--    only the status can change (as before), and every change is in the audit trail.

create table public.department_kpi_entries (
  id uuid primary key default gen_random_uuid(),
  kpi_id text not null,
  department text not null,
  period text not null,
  value numeric not null,
  notes text check (notes is null or length(notes) <= 500),
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid() references auth.users(id) on delete set null,
  unique (kpi_id, period),
  -- Each KPI belongs to one department and has its own reporting period.
  constraint department_kpi_entries_kpi_valid check (
    (kpi_id = 'kpi-enrolment'     and department = 'operations' and period ~ '^\d{4}-T[1-4]$') or
    (kpi_id = 'kpi-completion'    and department = 'operations' and period ~ '^\d{4}-T[1-4]$') or
    (kpi_id = 'kpi-farmrevenue'   and department = 'farm'       and period ~ '^\d{4}-(0[1-9]|1[0-2])$') or
    (kpi_id = 'kpi-mortality'     and department = 'farm'       and period ~ '^\d{4}-W(0[1-9]|[1-4]\d|5[0-3])$') or
    (kpi_id = 'kpi-enquiries'     and department = 'marketing'  and period ~ '^\d{4}-(0[1-9]|1[0-2])$') or
    (kpi_id = 'kpi-conversion'    and department = 'marketing'  and period ~ '^\d{4}-(0[1-9]|1[0-2])$') or
    (kpi_id = 'kpi-alumni'        and department = 'alumni'     and period ~ '^\d{4}-Q[1-4]$')
  ),
  -- Counts and rand amounts are never negative; percentages are 0-100.
  constraint department_kpi_entries_value_valid check (
    value >= 0 and (kpi_id not in ('kpi-completion', 'kpi-mortality', 'kpi-conversion', 'kpi-alumni') or value <= 100)
  )
);
create index on public.department_kpi_entries (updated_by);

alter table public.department_kpi_entries enable row level security;
create policy "department figures read" on public.department_kpi_entries for select to authenticated
  using ((select private.current_app_role()) is not null);
create policy "department figures insert" on public.department_kpi_entries for insert to authenticated
  with check ((select private.current_app_roles()) && array[department, 'admin']);
create policy "department figures update" on public.department_kpi_entries for update to authenticated
  using ((select private.current_app_roles()) && array[department, 'admin'])
  with check ((select private.current_app_roles()) && array[department, 'admin']);
create policy "department figures delete" on public.department_kpi_entries for delete to authenticated
  using ((select private.current_app_roles()) && array[department, 'admin']);

-- Months and quarters cannot be in the future (same trigger as the other data tables;
-- terms and weeks are checked by the form).
create trigger department_kpi_entries_no_future_period before insert or update on public.department_kpi_entries
  for each row execute function private.reject_future_period();

alter publication supabase_realtime add table public.department_kpi_entries;

-- Raising corrective actions.
grant insert (id, risk_id, department_role, description, owner, due_date, status) on public.corrective_actions to authenticated;
create policy "actions insert" on public.corrective_actions for insert to authenticated
  with check (
    status = 'Open'
    and length(trim(description)) between 5 and 500
    and length(trim(owner)) between 2 and 100
    and (
      (select private.current_app_role()) in ('executive', 'admin')
      or (select private.current_app_roles()) @> array[department_role]
    )
  );

-- Applied separately as migration "kpi_snapshots_delete": the HR / Finance / admin
-- browser removes summaries of KPIs that no longer have figures, so other roles
-- (e.g. Board) stop seeing them.
create policy "kpi delete" on public.kpi_snapshots for delete to authenticated
  using ((select private.current_app_roles()) && array['hr','finance','admin']);
grant delete on public.kpi_snapshots to authenticated;
