-- Phase 2 Hub: threaded replies and lightweight message reactions.
alter table public.cohort_messages
  add column if not exists reply_to_id uuid null references public.cohort_messages(id) on delete set null;

create index if not exists cohort_messages_replies_idx
  on public.cohort_messages(reply_to_id) where reply_to_id is not null;

create table if not exists public.cohort_message_reactions (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.cohort_messages(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  emoji text not null check (emoji in ('👍','❤️','😂')),
  created_at timestamptz not null default now(),
  constraint cohort_message_reactions_once unique (message_id, user_id, emoji)
);

create index if not exists cohort_message_reactions_message_idx
  on public.cohort_message_reactions(message_id);

alter table public.cohort_message_reactions enable row level security;
grant select, insert, delete on public.cohort_message_reactions to authenticated;

drop policy if exists cohort_message_reactions_read_members on public.cohort_message_reactions;
create policy cohort_message_reactions_read_members on public.cohort_message_reactions
  for select to authenticated using (
    exists (
      select 1 from public.cohort_messages m
      where m.id = message_id and public.is_cohort_member(m.cohort_id)
    )
  );

drop policy if exists cohort_message_reactions_add_own on public.cohort_message_reactions;
create policy cohort_message_reactions_add_own on public.cohort_message_reactions
  for insert to authenticated with check (
    user_id = auth.uid() and exists (
      select 1 from public.cohort_messages m
      where m.id = message_id and public.is_cohort_member(m.cohort_id)
    )
  );

drop policy if exists cohort_message_reactions_remove_own on public.cohort_message_reactions;
create policy cohort_message_reactions_remove_own on public.cohort_message_reactions
  for delete to authenticated using (user_id = auth.uid());

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public'
         and tablename = 'cohort_message_reactions'
     ) then
    alter publication supabase_realtime add table public.cohort_message_reactions;
  end if;
end $$;
