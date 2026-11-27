-- Applied to project vyfxolqtmqvgkpxyxzuj as migration "kpi_snapshots_updated_by_index".
create index if not exists kpi_snapshots_updated_by_idx on public.kpi_snapshots (updated_by);
