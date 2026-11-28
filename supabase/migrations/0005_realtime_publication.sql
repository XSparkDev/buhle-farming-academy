-- Applied to project vyfxolqtmqvgkpxyxzuj as migration "realtime_publication".
-- Lets signed-in clients receive live changes (RLS still decides which rows each user receives).
alter publication supabase_realtime add table
  public.hr_employees, public.hr_attendance, public.hr_records, public.hr_config,
  public.finance_entries, public.kpi_snapshots, public.kpi_thresholds, public.corrective_actions;
