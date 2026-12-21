-- Shared academic dates entered by cohort administrators.
create table if not exists public.academic_events (
  id uuid primary key default gen_random_uuid(),
  cohort_id uuid not null references public.cohorts(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  event_date date not null,
  description text not null default '' check (char_length(description) <= 1000),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now()
);
create index if not exists academic_events_cohort_date_idx on public.academic_events(cohort_id, event_date);
alter table public.academic_events enable row level security;
grant select, insert, update, delete on public.academic_events to authenticated;
drop policy if exists academic_events_read on public.academic_events;
create policy academic_events_read on public.academic_events for select to authenticated
  using (public.is_cohort_member(cohort_id));
drop policy if exists academic_events_admin on public.academic_events;
create policy academic_events_admin on public.academic_events for all to authenticated
  using (public.has_cohort_role(cohort_id, array['Cohort admin']))
  with check (public.has_cohort_role(cohort_id, array['Cohort admin']) and created_by = auth.uid());
