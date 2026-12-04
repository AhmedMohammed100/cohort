-- Shared class chat, course note files, and enforced role capabilities.
-- Run after 0001_initial.sql in the Supabase SQL Editor.

alter table public.cohort_members enable row level security;
grant usage on schema public to authenticated;
grant select on table public.cohort_members to authenticated;
grant select, insert, update, delete on table public.user_snapshots to authenticated;

create or replace function public.is_cohort_member(p_cohort_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.cohort_members where cohort_id = p_cohort_id and user_id = auth.uid());
$$;
revoke all on function public.is_cohort_member(uuid) from public;
grant execute on function public.is_cohort_member(uuid) to authenticated;

create or replace function public.is_cohort_member_text(p_cohort_id text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.cohort_members where cohort_id::text = p_cohort_id and user_id = auth.uid());
$$;
revoke all on function public.is_cohort_member_text(text) from public;
grant execute on function public.is_cohort_member_text(text) to authenticated;

create or replace function public.has_cohort_role(p_cohort_id uuid, p_roles text[])
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.cohort_members where cohort_id = p_cohort_id and user_id = auth.uid() and role = any(p_roles));
$$;
revoke all on function public.has_cohort_role(uuid,text[]) from public;
grant execute on function public.has_cohort_role(uuid,text[]) to authenticated;

drop policy if exists cohort_members_select_same_cohort on public.cohort_members;
create policy cohort_members_select_same_cohort on public.cohort_members
  for select to authenticated using (public.is_cohort_member(cohort_id));

create table if not exists public.cohort_messages (
  id uuid primary key default gen_random_uuid(),
  cohort_id uuid not null references public.cohorts(id) on delete cascade,
  user_id uuid not null,
  channel text not null,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now(),
  constraint cohort_messages_channel_allowed check (channel in ('announcements','DIT111','DIT103','ICT','PROGRAMMING','DIT107','DIT101')),
  constraint cohort_messages_member_fkey foreign key (cohort_id,user_id) references public.cohort_members(cohort_id,user_id) on delete cascade
);
create index if not exists cohort_messages_feed_idx on public.cohort_messages(cohort_id, channel, created_at desc);
alter table public.cohort_messages enable row level security;
grant select, insert on table public.cohort_messages to authenticated;
drop policy if exists cohort_messages_read_members on public.cohort_messages;
create policy cohort_messages_read_members on public.cohort_messages
  for select to authenticated using (public.is_cohort_member(cohort_id));
drop policy if exists cohort_messages_send_members on public.cohort_messages;
create policy cohort_messages_send_members on public.cohort_messages
  for insert to authenticated with check (
    user_id = auth.uid() and public.is_cohort_member(cohort_id)
    and (channel <> 'announcements' or public.has_cohort_role(cohort_id, array['Course rep','Cohort admin']))
  );

create table if not exists public.course_notes (
  id uuid primary key default gen_random_uuid(),
  cohort_id uuid not null references public.cohorts(id) on delete cascade,
  course_key text not null check (course_key in ('DIT111','DIT103','ICT','PROGRAMMING','DIT107','DIT101')),
  title text not null check (char_length(title) between 1 and 160),
  file_name text not null,
  storage_path text not null unique,
  mime_type text not null default 'application/octet-stream',
  file_size bigint not null default 0 check (file_size >= 0 and file_size <= 20971520),
  uploaded_by uuid not null references auth.users(id) on delete cascade,
  uploaded_by_name text not null default '',
  verified boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists course_notes_folder_idx on public.course_notes(cohort_id, course_key, created_at desc);
alter table public.course_notes enable row level security;
grant select, insert, update on table public.course_notes to authenticated;
drop policy if exists course_notes_read_members on public.course_notes;
create policy course_notes_read_members on public.course_notes
  for select to authenticated using (public.is_cohort_member(cohort_id));
drop policy if exists course_notes_upload_members on public.course_notes;
create policy course_notes_upload_members on public.course_notes
  for insert to authenticated with check (uploaded_by = auth.uid() and public.is_cohort_member(cohort_id));
drop policy if exists course_notes_verify_reps on public.course_notes;
create policy course_notes_verify_reps on public.course_notes
  for update to authenticated using (public.has_cohort_role(cohort_id, array['Course rep','Cohort admin']))
  with check (public.has_cohort_role(cohort_id, array['Course rep','Cohort admin']));

create or replace function public.join_cohort(p_invite_code text, p_display_name text default '')
returns uuid language plpgsql security definer set search_path = public as $$
declare
  target_cohort uuid;
  resolved_name text;
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  select id into target_cohort from public.cohorts where invite_code = p_invite_code;
  if target_cohort is null then raise exception 'Invalid cohort invite code'; end if;
  select coalesce(
    nullif(trim(p_display_name), ''),
    nullif(trim((select raw_user_meta_data->>'display_name' from auth.users where id = auth.uid())), ''),
    'Student'
  ) into resolved_name;
  insert into public.cohort_members(cohort_id,user_id,display_name)
    values(target_cohort,auth.uid(),resolved_name)
    on conflict(cohort_id,user_id) do update
    set display_name = case
      when excluded.display_name = 'Student' and cohort_members.display_name <> '' then cohort_members.display_name
      else excluded.display_name
    end;
  return target_cohort;
end; $$;
revoke all on function public.join_cohort(text,text) from public;
grant execute on function public.join_cohort(text,text) to authenticated;

update public.cohort_members m
set display_name = coalesce(nullif(trim(u.raw_user_meta_data->>'display_name'), ''), m.display_name)
from auth.users u
where m.user_id = u.id and (trim(m.display_name) = '' or m.display_name = 'Student')
  and nullif(trim(u.raw_user_meta_data->>'display_name'), '') is not null;

create or replace function public.set_cohort_member_role(p_user_id uuid, p_role text)
returns void language plpgsql security definer set search_path = public as $$
declare caller_cohort uuid;
begin
  if p_role not in ('Student','Course rep','Cohort admin') then raise exception 'Invalid cohort role'; end if;
  select cohort_id into caller_cohort from public.cohort_members
    where user_id = auth.uid() and role = 'Cohort admin' limit 1;
  if caller_cohort is null then raise exception 'Only a cohort admin can change roles'; end if;
  if not exists (select 1 from public.cohort_members where cohort_id = caller_cohort and user_id = p_user_id) then
    raise exception 'That user is not in your cohort';
  end if;
  if p_user_id = auth.uid() and p_role <> 'Cohort admin'
     and not exists (select 1 from public.cohort_members where cohort_id = caller_cohort and role = 'Cohort admin' and user_id <> auth.uid()) then
    raise exception 'Promote another admin before changing your own role';
  end if;
  update public.cohort_members set role = p_role where cohort_id = caller_cohort and user_id = p_user_id;
end; $$;
revoke all on function public.set_cohort_member_role(uuid,text) from public;
grant execute on function public.set_cohort_member_role(uuid,text) to authenticated;

grant usage on schema storage to authenticated;
grant select, insert, delete on table storage.objects to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('course-notes', 'course-notes', false, 20971520,
  array['application/pdf','text/plain','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/msword','application/vnd.openxmlformats-officedocument.presentationml.presentation','application/vnd.ms-powerpoint','image/jpeg','image/png'])
on conflict (id) do update set public = false, file_size_limit = 20971520, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists course_notes_storage_read_members on storage.objects;
create policy course_notes_storage_read_members on storage.objects for select to authenticated
  using (bucket_id = 'course-notes' and public.is_cohort_member_text(split_part(name, '/', 1)));
drop policy if exists course_notes_storage_upload_own on storage.objects;
create policy course_notes_storage_upload_own on storage.objects for insert to authenticated
  with check (bucket_id = 'course-notes' and split_part(name, '/', 2) = auth.uid()::text
    and public.is_cohort_member_text(split_part(name, '/', 1)));

drop policy if exists course_notes_storage_delete_own on storage.objects;
create policy course_notes_storage_delete_own on storage.objects for delete to authenticated
  using (bucket_id = 'course-notes' and split_part(name, '/', 2) = auth.uid()::text
    and public.is_cohort_member_text(split_part(name, '/', 1)));
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'cohort_messages') then
    alter publication supabase_realtime add table public.cohort_messages;
  end if;
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'cohort_members') then
    alter publication supabase_realtime add table public.cohort_members;
  end if;
end $$;





