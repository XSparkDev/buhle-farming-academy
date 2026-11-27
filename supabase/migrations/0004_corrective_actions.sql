-- Applied to project vyfxolqtmqvgkpxyxzuj as migration "corrective_actions".
-- Corrective actions with a status-only update path and a tamper-proof audit trail.
create table public.corrective_actions (
  id text primary key,
  risk_id text not null,
  department_role text not null check (department_role in ('finance','operations','farm','hr','marketing','alumni')),
  description text not null,
  owner text not null,
  due_date date not null,
  status text not null check (status in ('Open','In Progress','Completed','Overdue','Cancelled')),
  created_date date not null default current_date,
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid() references auth.users(id) on delete set null
);
create index on public.corrective_actions (updated_by);

create table public.corrective_action_history (
  id bigint generated always as identity primary key,
  action_id text not null references public.corrective_actions(id) on delete cascade,
  from_status text,
  to_status text not null,
  changed_by uuid references auth.users(id) on delete set null,
  changed_at timestamptz not null default now()
);
create index on public.corrective_action_history (action_id);
create index on public.corrective_action_history (changed_by);

alter table public.corrective_actions enable row level security;
alter table public.corrective_action_history enable row level security;

-- Everyone with a role reads actions (Overview, dashboards, reports use them).
create policy "actions read" on public.corrective_actions for select to authenticated
  using ((select private.current_app_role()) is not null);
-- Status changes: executive/admin on any action; a department role on its own department's actions.
create policy "actions update" on public.corrective_actions for update to authenticated
  using ((select private.current_app_role()) in ('executive','admin') or (select private.current_app_role()) = department_role)
  with check ((select private.current_app_role()) in ('executive','admin') or (select private.current_app_role()) = department_role);
-- Only the status may be changed from the app (no inserts/deletes, no editing other fields).
revoke insert, update, delete on public.corrective_actions from anon, authenticated;
grant update (status) on public.corrective_actions to authenticated;

create policy "action history read" on public.corrective_action_history for select to authenticated
  using ((select private.current_app_role()) in ('executive','admin'));
revoke insert, update, delete on public.corrective_action_history from anon, authenticated;

-- Stamp who/when and write the audit trail (runs as owner, so users can't forge history).
create function private.log_action_status() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status is distinct from old.status then
    new.updated_at := now();
    new.updated_by := auth.uid();
    insert into public.corrective_action_history (action_id, from_status, to_status, changed_by)
    values (new.id, old.status, new.status, auth.uid());
  end if;
  return new;
end $$;
revoke all on function private.log_action_status() from public, anon, authenticated;
create trigger corrective_actions_status_audit before update on public.corrective_actions
  for each row execute function private.log_action_status();

insert into public.corrective_actions (id, risk_id, department_role, description, owner, due_date, status, created_date) values
  ('act-1','risk-2','finance','Convene emergency budget review with department heads; freeze non-essential spend.','CFO','2026-09-15','In Progress','2026-09-02'),
  ('act-2','risk-3','farm','Engage veterinary services for full disease screening across poultry houses.','Farm Manager','2026-09-10','Overdue','2026-09-05'),
  ('act-3','risk-4','hr','Review shift patterns for farm labour team and launch wellness check-in programme.','HR Manager','2026-09-22','Open','2026-09-09'),
  ('act-4','risk-1','finance','Present revised commercial pricing proposal to Exco.','Commercial Manager','2026-09-29','Open','2026-08-16'),
  ('act-5','risk-5','marketing','Launch digital enquiry campaign targeting Mpumalanga & Gauteng school leavers.','Marketing Manager','2026-09-30','In Progress','2026-08-22'),
  ('act-6','risk-6','operations','Review bursary offering and recruitment channels ahead of Q1 intake.','Head of Training','2026-10-10','Open','2026-08-01');
