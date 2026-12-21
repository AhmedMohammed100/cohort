-- Allow members to manage their own messages and authors or admins to remove notes.
alter table public.cohort_messages add column if not exists edited_at timestamptz;
grant update(body) on public.cohort_messages to authenticated;
drop policy if exists cohort_messages_edit_own on public.cohort_messages;
create policy cohort_messages_edit_own on public.cohort_messages for update to authenticated
  using (user_id = auth.uid() and public.is_cohort_member(cohort_id))
  with check (user_id = auth.uid() and public.is_cohort_member(cohort_id));

create or replace function public.set_message_edited_at()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.body is distinct from old.body then new.edited_at = now(); end if;
  return new;
end;
$$;
drop trigger if exists set_message_edited_at on public.cohort_messages;
create trigger set_message_edited_at before update of body on public.cohort_messages
  for each row execute function public.set_message_edited_at();

grant delete on public.course_notes to authenticated;
drop policy if exists course_notes_delete_author_admin on public.course_notes;
create policy course_notes_delete_author_admin on public.course_notes for delete to authenticated
  using (public.is_cohort_member(cohort_id) and
    (uploaded_by = auth.uid() or public.has_cohort_role(cohort_id, array['Cohort admin'])));

drop policy if exists course_notes_storage_delete_admin on storage.objects;
create policy course_notes_storage_delete_admin on storage.objects for delete to authenticated
  using (bucket_id = 'course-notes' and exists (
    select 1 from public.cohort_members m
    where m.cohort_id::text = split_part(name, '/', 1)
      and m.user_id = auth.uid() and m.role = 'Cohort admin'
  ));
