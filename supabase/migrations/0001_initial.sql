-- Cohort Hub schema for the ATU Diploma in Information Technology class.
-- Change the placeholder invite code before sharing the app.
create extension if not exists pgcrypto;
create table if not exists public.cohorts (id uuid primary key default gen_random_uuid(), name text not null, institution text not null, programme text not null, invite_code text unique not null, created_at timestamptz not null default now());
create table if not exists public.cohort_members (cohort_id uuid not null references public.cohorts(id) on delete cascade, user_id uuid not null references auth.users(id) on delete cascade, display_name text not null default '', role text not null default 'Student' check (role in ('Student','Course rep','Cohort admin')), joined_at timestamptz not null default now(), primary key (cohort_id,user_id));
create table if not exists public.user_snapshots (user_id uuid primary key references auth.users(id) on delete cascade, snapshot jsonb not null default '{}'::jsonb, updated_at timestamptz not null default now());
insert into public.cohorts(name,institution,programme,invite_code) values ('DIT Morning Class','Accra Technical University','Diploma in Information Technology','CHANGE_THIS_INVITE_CODE') on conflict (invite_code) do nothing;
alter table public.cohorts enable row level security;
alter table public.cohort_members enable row level security;
alter table public.user_snapshots enable row level security;
create policy cohort_members_select_own on public.cohort_members for select to authenticated using (user_id = auth.uid());
create policy user_snapshots_manage_own on public.user_snapshots for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create or replace function public.join_cohort(p_invite_code text,p_display_name text default '') returns uuid language plpgsql security definer set search_path = public as $$
declare target_cohort uuid;
begin
 if auth.uid() is null then raise exception 'Sign in required'; end if;
 select id into target_cohort from public.cohorts where invite_code = p_invite_code;
 if target_cohort is null then raise exception 'Invalid cohort invite code'; end if;
 insert into public.cohort_members(cohort_id,user_id,display_name) values(target_cohort,auth.uid(),coalesce(nullif(trim(p_display_name),''),'Student')) on conflict(cohort_id,user_id) do update set display_name=case when trim(excluded.display_name)='' then cohort_members.display_name else excluded.display_name end;
 return target_cohort;
end; $$;
revoke all on function public.join_cohort(text,text) from public;
grant execute on function public.join_cohort(text,text) to authenticated;
