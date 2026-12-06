-- Private chat attachments for cohort members (images, documents, video, and audio).
create table if not exists public.cohort_message_attachments (
  id uuid primary key default gen_random_uuid(),
  cohort_id uuid not null references public.cohorts(id) on delete cascade,
  message_id uuid not null references public.cohort_messages(id) on delete cascade,
  user_id uuid not null,
  file_name text not null check (char_length(file_name) between 1 and 255),
  storage_path text not null unique,
  mime_type text not null default 'application/octet-stream',
  file_size bigint not null check (file_size > 0 and file_size <= 52428800),
  created_at timestamptz not null default now(),
  constraint cohort_message_attachments_member_fkey
    foreign key (cohort_id,user_id) references public.cohort_members(cohort_id,user_id) on delete cascade
);

create index if not exists cohort_message_attachments_message_idx
  on public.cohort_message_attachments(message_id, created_at);

alter table public.cohort_message_attachments enable row level security;
grant select, insert on public.cohort_message_attachments to authenticated;

-- Let a sender clean up a message if uploading its attachment metadata fails.
grant delete on public.cohort_messages to authenticated;
drop policy if exists cohort_messages_delete_own on public.cohort_messages;
create policy cohort_messages_delete_own on public.cohort_messages
  for delete to authenticated using (user_id = auth.uid() and public.is_cohort_member(cohort_id));

drop policy if exists cohort_message_attachments_read_members on public.cohort_message_attachments;
create policy cohort_message_attachments_read_members on public.cohort_message_attachments
  for select to authenticated using (public.is_cohort_member(cohort_id));

drop policy if exists cohort_message_attachments_add_own on public.cohort_message_attachments;
create policy cohort_message_attachments_add_own on public.cohort_message_attachments
  for insert to authenticated with check (
    user_id = auth.uid()
    and public.is_cohort_member(cohort_id)
    and exists (
      select 1 from public.cohort_messages m
      where m.id = message_id and m.cohort_id = cohort_message_attachments.cohort_id and m.user_id = auth.uid()
    )
    and storage_path like cohort_id::text || '/' || auth.uid()::text || '/%'
  );

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('hub-attachments', 'hub-attachments', false, 52428800, null)
on conflict (id) do update set public = false, file_size_limit = 52428800, allowed_mime_types = null;

drop policy if exists hub_attachments_read_cohort on storage.objects;
create policy hub_attachments_read_cohort on storage.objects for select to authenticated
  using (bucket_id = 'hub-attachments' and public.is_cohort_member_text(split_part(name, '/', 1)));

drop policy if exists hub_attachments_upload_own on storage.objects;
create policy hub_attachments_upload_own on storage.objects for insert to authenticated
  with check (bucket_id = 'hub-attachments'
    and split_part(name, '/', 2) = auth.uid()::text
    and public.is_cohort_member_text(split_part(name, '/', 1)));

drop policy if exists hub_attachments_delete_own on storage.objects;
create policy hub_attachments_delete_own on storage.objects for delete to authenticated
  using (bucket_id = 'hub-attachments'
    and split_part(name, '/', 2) = auth.uid()::text
    and public.is_cohort_member_text(split_part(name, '/', 1)));

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public'
         and tablename = 'cohort_message_attachments'
     ) then
    alter publication supabase_realtime add table public.cohort_message_attachments;
  end if;
end $$;
