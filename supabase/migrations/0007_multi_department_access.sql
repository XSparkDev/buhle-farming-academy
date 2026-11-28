-- Applied to project vyfxolqtmqvgkpxyxzuj as migration "multi_department_access".
-- A user can now belong to several departments. Their access is their main role
-- (profiles.role) plus every department in profiles.departments. All department
-- checks in RLS use private.current_app_roles(); admin-only checks still use the
-- main role, and departments can only hold department roles, never admin.

alter table public.profiles
  add column departments text[] not null default '{}'
  check (departments <@ array['finance','operations','farm','hr','marketing','alumni']::text[]);

update public.profiles set departments = array[role]
where role in ('finance','operations','farm','hr','marketing','alumni');

create function private.current_app_roles() returns text[]
language sql stable security definer set search_path = '' as $$
  select case when role is null then '{}'::text[] else array[role] || departments end
  from public.profiles where id = (select auth.uid())
$$;
revoke all on function private.current_app_roles() from public, anon;
grant execute on function private.current_app_roles() to authenticated;

-- HR tables
do $$
declare t text;
begin
  foreach t in array array['hr_employees','hr_attendance','hr_records','hr_config'] loop
    execute format('drop policy "%1$s read" on public.%1$s', t);
    execute format('drop policy "%1$s insert" on public.%1$s', t);
    execute format('drop policy "%1$s update" on public.%1$s', t);
    execute format('drop policy "%1$s delete" on public.%1$s', t);
    execute format($f$create policy "%1$s read" on public.%1$s for select to authenticated
      using ((select private.current_app_roles()) && array['hr','executive','admin'])$f$, t);
    execute format($f$create policy "%1$s insert" on public.%1$s for insert to authenticated
      with check ((select private.current_app_roles()) && array['hr','admin'])$f$, t);
    execute format($f$create policy "%1$s update" on public.%1$s for update to authenticated
      using ((select private.current_app_roles()) && array['hr','admin'])
      with check ((select private.current_app_roles()) && array['hr','admin'])$f$, t);
    execute format($f$create policy "%1$s delete" on public.%1$s for delete to authenticated
      using ((select private.current_app_roles()) && array['hr','admin'])$f$, t);
  end loop;
end $$;

-- Finance
drop policy "finance read" on public.finance_entries;
drop policy "finance insert" on public.finance_entries;
drop policy "finance update" on public.finance_entries;
drop policy "finance delete" on public.finance_entries;
create policy "finance read" on public.finance_entries for select to authenticated
  using ((select private.current_app_roles()) && array['finance','executive','admin']);
create policy "finance insert" on public.finance_entries for insert to authenticated
  with check ((select private.current_app_roles()) && array['finance','admin']);
create policy "finance update" on public.finance_entries for update to authenticated
  using ((select private.current_app_roles()) && array['finance','admin'])
  with check ((select private.current_app_roles()) && array['finance','admin']);
create policy "finance delete" on public.finance_entries for delete to authenticated
  using ((select private.current_app_roles()) && array['finance','admin']);

-- KPI snapshots (published by HR / Finance)
drop policy "kpi insert" on public.kpi_snapshots;
drop policy "kpi update" on public.kpi_snapshots;
create policy "kpi insert" on public.kpi_snapshots for insert to authenticated
  with check ((select private.current_app_roles()) && array['hr','finance','admin']);
create policy "kpi update" on public.kpi_snapshots for update to authenticated
  using ((select private.current_app_roles()) && array['hr','finance','admin'])
  with check ((select private.current_app_roles()) && array['hr','finance','admin']);

-- Corrective actions: executive/admin, or any department the user belongs to
drop policy "actions update" on public.corrective_actions;
create policy "actions update" on public.corrective_actions for update to authenticated
  using ((select private.current_app_role()) in ('executive','admin') or (select private.current_app_roles()) @> array[department_role])
  with check ((select private.current_app_role()) in ('executive','admin') or (select private.current_app_roles()) @> array[department_role]);
