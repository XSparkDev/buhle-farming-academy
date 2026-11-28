-- Applied to project vyfxolqtmqvgkpxyxzuj as migration "data_validation".
-- The same rules as the data-entry forms, enforced by the database so they hold
-- however the data arrives (another client, the API, a script):
--   * periods are real months (YYYY-MM) or quarters (YYYY-Qn), never in the future
--     (a future period would become the "latest" one and take over the KPIs);
--   * amounts and counts are not negative, and parts never exceed their totals.

alter table public.finance_entries
  add constraint finance_entries_period_valid check (period ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  add constraint finance_entries_amounts_valid check (budget_amount >= 0 and actual_amount >= 0);

alter table public.hr_attendance
  add constraint hr_attendance_period_valid check (period ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  add constraint hr_attendance_days_valid check (scheduled_days > 0 and absent_days >= 0 and absent_days <= scheduled_days);

-- hr_records keeps each form's row as JSON; this returns what is wrong with one, or null.
create function private.hr_record_problem(store text, d jsonb) returns text
language plpgsql immutable set search_path = '' as $$
declare
  k text;
  v jsonb;
begin
  -- No negative numbers anywhere (vacancy costs are one level down).
  for k, v in select key, value from jsonb_each(d) loop
    if jsonb_typeof(v) = 'number' and (v #>> '{}')::numeric < 0 then
      return k || ' cannot be negative';
    end if;
    if jsonb_typeof(v) = 'object' and exists (
      select 1 from jsonb_each(v) e where jsonb_typeof(e.value) = 'number' and (e.value #>> '{}')::numeric < 0
    ) then
      return k || ' cannot be negative';
    end if;
  end loop;

  if d ? 'period' then
    if store = 'payroll' then
      if d->>'period' !~ '^\d{4}-(0[1-9]|1[0-2])$' then return 'period must be a month (YYYY-MM)'; end if;
    elsif d->>'period' !~ '^\d{4}-Q[1-4]$' then
      return 'period must be a quarter (YYYY-Qn)';
    end if;
  end if;

  if store = 'payroll' and (d->>'correctTransactions')::numeric > (d->>'totalTransactions')::numeric then
    return 'correct transactions exceed total transactions';
  elsif store = 'compliance' and (d->>'compliantCount')::numeric + (d->>'nonCompliantCount')::numeric > (d->>'applicableCount')::numeric then
    return 'compliant plus non-compliant exceed applicable';
  elsif store = 'benefits_util' and (d->>'enrolledCount')::numeric > (d->>'eligibleCount')::numeric then
    return 'enrolled exceeds eligible';
  elsif store = 'engagement' and ((d->>'respondents')::numeric > (d->>'totalEmployees')::numeric or (d->>'avgScore')::numeric > 10) then
    return 'respondents exceed total employees, or score above 10';
  elsif store = 'training' and (d->>'completedTrainings')::numeric > (d->>'assignedTrainings')::numeric then
    return 'completed trainings exceed assigned trainings';
  elsif store = 'salary_split' and (d->>'corePct')::numeric > 100 then
    return 'core function % above 100';
  elsif store = 'vacancy' and (d->>'offersAccepted')::numeric > (d->>'offersExtended')::numeric then
    return 'offers accepted exceed offers extended';
  end if;
  return null;
end $$;
grant execute on function private.hr_record_problem(text, jsonb) to authenticated;

alter table public.hr_records
  add constraint hr_records_valid check (private.hr_record_problem(store, data) is null);

-- "Not in the future" depends on today's date, so it is a trigger, not a check.
create function private.reject_future_period() returns trigger
language plpgsql set search_path = '' as $$
declare
  -- to_jsonb(new) works for every table; reading new.data / new.period directly fails
  -- on tables that lack that column.
  p text := case when tg_table_name = 'hr_records' then to_jsonb(new)->'data'->>'period' else to_jsonb(new)->>'period' end;
  local_now timestamp := now() at time zone 'Africa/Johannesburg';
begin
  -- Only well-formed periods are compared; malformed ones are left to the check constraints.
  if p ~ '^\d{4}-Q[1-4]$' then
    if p > to_char(local_now, 'YYYY') || '-Q' || to_char(local_now, 'Q') then
      raise exception 'Period % is in the future.', p using errcode = '23514';
    end if;
  elsif p ~ '^\d{4}-(0[1-9]|1[0-2])$' then
    if p > to_char(local_now, 'YYYY-MM') then
      raise exception 'Period % is in the future.', p using errcode = '23514';
    end if;
  end if;
  return new;
end $$;

create trigger finance_entries_no_future_period before insert or update on public.finance_entries
  for each row execute function private.reject_future_period();
create trigger hr_attendance_no_future_period before insert or update on public.hr_attendance
  for each row execute function private.reject_future_period();
create trigger hr_records_no_future_period before insert or update on public.hr_records
  for each row execute function private.reject_future_period();
