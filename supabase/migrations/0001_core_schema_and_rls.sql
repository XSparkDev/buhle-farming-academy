-- Applied to project vyfxolqtmqvgkpxyxzuj as migration "core_schema_and_rls".
-- Demo seed rows were generated from the app's SEED_* arrays (migration "seed_demo_data");
-- the nine demo auth users + profile roles were created separately (passwords are not stored in the repo).

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null default '',
  email text not null default '',
  role text check (role in ('board','executive','department_manager','finance','operations','farm','hr','marketing','alumni','admin')),
  department text,
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;

create function private.current_app_role() returns text
language sql stable security definer set search_path = '' as $$
  select role from public.profiles where id = (select auth.uid())
$$;
revoke all on function private.current_app_role() from public, anon;
grant execute on function private.current_app_role() to authenticated;

-- new auth user -> profile with NO role until an admin assigns one
create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, name)
  values (new.id, coalesce(new.email, ''), coalesce(new.raw_user_meta_data->>'name', ''))
  on conflict (id) do nothing;
  return new;
end $$;
revoke all on function private.handle_new_user() from public, anon, authenticated;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

create policy "profiles read own or admin" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select private.current_app_role()) = 'admin');
create policy "profiles admin update" on public.profiles for update to authenticated
  using ((select private.current_app_role()) = 'admin')
  with check ((select private.current_app_role()) = 'admin');

create table public.hr_employees (
  id text primary key,
  name text not null,
  status text not null check (status in ('Active','Exited')),
  start_date date not null,
  exit_date date,
  exit_reason text,
  gender text check (gender in ('Female','Male')),
  age_group text check (age_group in ('Youth','Adult')),
  check (status <> 'Exited' or exit_date is not null)
);
create table public.hr_attendance (
  id text primary key,
  period text not null check (period ~ '^\d{4}-\d{2}$'),
  scheduled_days numeric not null check (scheduled_days >= 0),
  absent_days numeric not null check (absent_days >= 0),
  notes text
);
create table public.hr_records (
  store text not null,
  id text not null,
  data jsonb not null,
  primary key (store, id)
);
create table public.hr_config (
  id int primary key default 1 check (id = 1),
  hr_team_headcount int not null,
  sla_target_hours numeric not null,
  underrepresented_group_basis text not null check (underrepresented_group_basis in ('Youth','Female'))
);
create table public.finance_entries (
  id text primary key,
  period text not null check (period ~ '^\d{4}-\d{2}$'),
  type text not null check (type in ('income','expense')),
  category text not null,
  budget_amount numeric not null,
  actual_amount numeric not null
);
create table public.kpi_snapshots (
  kpi_id text primary key,
  kpi jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid() references auth.users(id) on delete set null
);

alter table public.hr_employees enable row level security;
alter table public.hr_attendance enable row level security;
alter table public.hr_records enable row level security;
alter table public.hr_config enable row level security;
alter table public.finance_entries enable row level security;
alter table public.kpi_snapshots enable row level security;

do $$
declare t text;
begin
  foreach t in array array['hr_employees','hr_attendance','hr_records','hr_config'] loop
    execute format($f$create policy "%1$s read" on public.%1$s for select to authenticated
      using ((select private.current_app_role()) in ('hr','executive','admin'))$f$, t);
    execute format($f$create policy "%1$s insert" on public.%1$s for insert to authenticated
      with check ((select private.current_app_role()) in ('hr','admin'))$f$, t);
    execute format($f$create policy "%1$s update" on public.%1$s for update to authenticated
      using ((select private.current_app_role()) in ('hr','admin'))
      with check ((select private.current_app_role()) in ('hr','admin'))$f$, t);
    execute format($f$create policy "%1$s delete" on public.%1$s for delete to authenticated
      using ((select private.current_app_role()) in ('hr','admin'))$f$, t);
  end loop;
end $$;

create policy "finance read" on public.finance_entries for select to authenticated
  using ((select private.current_app_role()) in ('finance','executive','admin'));
create policy "finance insert" on public.finance_entries for insert to authenticated
  with check ((select private.current_app_role()) in ('finance','admin'));
create policy "finance update" on public.finance_entries for update to authenticated
  using ((select private.current_app_role()) in ('finance','admin'))
  with check ((select private.current_app_role()) in ('finance','admin'));
create policy "finance delete" on public.finance_entries for delete to authenticated
  using ((select private.current_app_role()) in ('finance','admin'));

create policy "kpi read" on public.kpi_snapshots for select to authenticated
  using ((select private.current_app_role()) is not null);
create policy "kpi insert" on public.kpi_snapshots for insert to authenticated
  with check ((select private.current_app_role()) in ('hr','finance','admin'));
create policy "kpi update" on public.kpi_snapshots for update to authenticated
  using ((select private.current_app_role()) in ('hr','finance','admin'))
  with check ((select private.current_app_role()) in ('hr','finance','admin'));
