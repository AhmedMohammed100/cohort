-- Adds the study-group channels shown in the Hub channel rail.
alter table public.cohort_messages
  drop constraint if exists cohort_messages_channel_allowed;

alter table public.cohort_messages
  add constraint cohort_messages_channel_allowed
  check (channel in (
    'announcements', 'DIT111', 'DIT103', 'ICT', 'PROGRAMMING', 'DIT107', 'DIT101',
    'general-chat', 'exam-prep', 'assignments'
  ));
