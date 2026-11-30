-- Adds Business Development as a department. Applied to project
-- vyfxolqtmqvgkpxyxzuj on 30 November 2026 (SQL run with the Supabase CLI), and
-- the admin-create-user Edge Function was redeployed the same day.
--
-- It only widens existing rules. No rows are changed or removed. It runs in one
-- transaction, so if any statement fails nothing is changed.

begin;

-- 1. A user may have it as their access level or as one of their departments.
alter table public.profiles drop constraint profiles_role_check;
alter table public.profiles add constraint profiles_role_check
  check (role in ('board','executive','department_manager','finance','operations','farm','hr','marketing','alumni','business_development','admin'));

alter table public.profiles drop constraint profiles_departments_check;
alter table public.profiles add constraint profiles_departments_check
  check (departments <@ array['finance','operations','farm','hr','marketing','alumni','business_development']::text[]);

-- 2. Corrective actions can belong to it.
alter table public.corrective_actions drop constraint corrective_actions_department_role_check;
alter table public.corrective_actions add constraint corrective_actions_department_role_check
  check (department_role in ('finance','operations','farm','hr','marketing','alumni','business_development'));

-- 3. Its four monthly figures. The existing row-level security policies already
--    let a department (or an admin) write its own rows.
alter table public.department_kpi_entries drop constraint department_kpi_entries_kpi_valid;
alter table public.department_kpi_entries add constraint department_kpi_entries_kpi_valid check (
  (kpi_id = 'kpi-enrolment'     and department = 'operations' and period ~ '^\d{4}-T[1-4]$') or
  (kpi_id = 'kpi-completion'    and department = 'operations' and period ~ '^\d{4}-T[1-4]$') or
  (kpi_id = 'kpi-farmrevenue'   and department = 'farm'       and period ~ '^\d{4}-(0[1-9]|1[0-2])$') or
  (kpi_id = 'kpi-mortality'     and department = 'farm'       and period ~ '^\d{4}-W(0[1-9]|[1-4]\d|5[0-3])$') or
  (kpi_id = 'kpi-enquiries'     and department = 'marketing'  and period ~ '^\d{4}-(0[1-9]|1[0-2])$') or
  (kpi_id = 'kpi-conversion'    and department = 'marketing'  and period ~ '^\d{4}-(0[1-9]|1[0-2])$') or
  (kpi_id = 'kpi-alumni'        and department = 'alumni'     and period ~ '^\d{4}-Q[1-4]$') or
  (kpi_id in ('kpi-bd-new-leads','kpi-bd-active-projects','kpi-bd-project-value','kpi-bd-win-rate')
     and department = 'business_development' and period ~ '^\d{4}-(0[1-9]|1[0-2])$')
);

alter table public.department_kpi_entries drop constraint department_kpi_entries_value_valid;
alter table public.department_kpi_entries add constraint department_kpi_entries_value_valid check (
  value >= 0 and (kpi_id not in ('kpi-completion','kpi-mortality','kpi-conversion','kpi-alumni','kpi-bd-win-rate') or value <= 100)
);

commit;
