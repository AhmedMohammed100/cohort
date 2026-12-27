# Cohort Hub

A mobile-first Expo / React Native app for the Diploma in Information Technology morning class at Accra Technical University. It includes the supplied class timetable, lecture-room proximity check-in, assignments, notes, and class channels.

## Run locally on Windows

The dependencies are already installed in the `cohort` folder. From PowerShell, run:

```powershell
cd C:\cohort
node .\node_modules\expo\bin\cli start --clear
```

This launches the Expo CLI bundled in this project directly, without requiring `pnpm` or `npm` on your PATH. If you clone the repository into a clean folder, install dependencies first with `npm install`.

Scan the QR code with Expo Go. SQLite and the glass navigation blur are supported in Expo Go. Keep `.env` on your machine; it is ignored by Git.

## Supabase setup (required for real accounts and cloud sync)

1. Create a Supabase project.
2. In Supabase **SQL Editor**, run [supabase/migrations/0001_initial.sql](supabase/migrations/0001_initial.sql).
3. In the inserted `public.cohorts` row, change `CHANGE_THIS_INVITE_CODE` to a private code for your class. Share it directly with classmates.
4. Copy [.env.example](.env.example) to `.env`. Fill in the project URL and the project's publishable key. Never put a service-role key in the mobile app.
5. Restart Expo with `node .\node_modules\expo\bin\cli start --clear`.

The app uses Supabase Auth email/password sign-up and sign-in. New accounts need the class invite code. If email confirmation is enabled in Supabase, confirm your email first, then sign in with that code. Accounts must belong to the cohort before the app opens. After the shared-data migration, promote the first cohort admin with the SQL below; admins can then assign roles in the app and configure room coordinates.

## Shared chat, notes and roles

1. In Supabase **SQL Editor**, open a new query.
2. Copy the full contents of `supabase/migrations/0002_shared_hub_notes_roles.sql` from the project and run it. Expect **Success. No rows returned.**
3. Promote your own account to the first cohort admin once. Replace the email with the same email you use in Cohort Hub, then run:

```sql
update public.cohort_members m
set role = 'Cohort admin'
from auth.users u
where m.user_id = u.id
  and m.cohort_id = (select id from public.cohorts where name = 'DIT Morning Class' limit 1)
  and u.email = 'YOUR_SIGNUP_EMAIL'
returning user_id, role;
```

The migration creates shared course chat, a private Storage bucket, course note metadata, and role-protected policies. In the app, admins can assign roles from **Hub → Class members**. Students can chat in course channels and upload notes; Course reps can also post announcements and review notes; Cohort admins can manage member roles and have all rep capabilities. Role permissions are checked in Supabase as well as hidden or shown in the app.

### Hub conversation updates

After running migration `0002`, run `supabase/migrations/0003_hub_conversations.sql`, `supabase/migrations/0004_hub_attachments.sql`, and `supabase/migrations/0005_hub_study_group_channels.sql` in the Supabase SQL Editor. These add replies, reactions, private chat attachments, and the General chat, Exam prep, and Assignments channels. Chat uploads support images, documents, video, and audio up to 50 MB per file. Attachments are private to cohort members and open through a short-lived signed link.

### Shared data and uploads

Course folders and chat are cohort-wide, while assignments and attendance check-ins stay in each student's private snapshot. Notes accept PDF, Word, PowerPoint, text, JPG, and PNG files up to 20 MB. Files are stored in private Supabase Storage buckets and opened through short-lived signed links. The migrations enable realtime updates for chat and its attachments when the Supabase realtime publication is available.

## UI refresh

The floating navigation now uses a translucent glass capsule with a curved active highlight, course folders use distinct colors, and the app has refined buttons, top bar, and page headers.

## Phase 4: AI study assistant

The Notes tab has a course-specific study assistant with **Explain**, **Summarize**, and **Practice** modes. Students can paste course text to ground a summary or practice set. AI answers are labeled and should be checked against course materials; they are not official lecturer instructions or grading decisions. Cohort Hub does not store assistant chat history. Questions and any pasted text are sent to the configured AI provider for processing.

The assistant runs through a Supabase Edge Function so the AI provider key stays off student phones. To enable live answers:

1. Install the Supabase CLI if needed, then sign in in PowerShell with `npx supabase login`.
2. Link the local project to the same Supabase project: `npx supabase link --project-ref YOUR_PROJECT_REF`. Find the project ref in Supabase **Project Settings → General**.
3. In Supabase **Project Settings → Edge Functions → Secrets**, add `GEMINI_API_KEY` and paste your key from Google AI Studio as its value. Optionally set `GEMINI_MODEL` to a model available to your account; the function defaults to the low-latency `gemini-3.5-flash-lite`.
4. From `C:\cohort`, deploy the function with `npx supabase functions deploy study-assistant`.

The mobile app only needs the existing Supabase URL and publishable key in `.env`. Never put the Gemini key in `.env`, any `EXPO_PUBLIC_` variable, or GitHub. The assistant requires an internet connection and is unavailable until the Edge Function and secret are configured.

### Assistant integrations

Open the assistant from the sparkle button in the header or from a course folder. Ask about the weekly timetable, personal tasks or academic events entered in Cohort Hub. Cohort admins can add and remove academic dates from Today → Month → Edit academic dates.

Attach a PDF, DOCX, text file or JPEG, PNG or WebP image up to 4 MB for analysis. Choose Image to request a generated image. On an answer, choose Word or PDF, then select a course folder or Hub channel and confirm sharing. Generated images can also be shared. Shared files are visible to cohort members. Posting to Announcements requires a rep or admin role.

Apply `supabase/migrations/0006_academic_events.sql` in the Supabase SQL Editor if you have not already, then redeploy with `npx supabase functions deploy study-assistant`. Restart the app after updating. The calendar contains dates entered by your cohort and does not automatically import the university's official calendar.

Text requests send the question, selected attachment, recent assistant conversation, timetable, tasks and academic events to Gemini. Image mode sends only the description to Cloudflare Workers AI using FLUX.1 Schnell. Assistant conversations are held in memory for the current app session. Review generated content before sharing.

#### Enable image generation

1. Create a Cloudflare account and open **Workers AI** in the dashboard. Select **Use REST API** and create a Workers AI API token. Copy the account ID and token.
2. In Supabase **Edge Functions → Secrets**, add `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_AI_TOKEN` with those values. Keep the existing `GEMINI_API_KEY`.
3. Run `npx supabase functions deploy study-assistant` from the project folder, then restart Expo.

Cloudflare Workers Free includes a shared daily allocation of 10,000 Neurons. Requests stop when the free allocation is exhausted. Paid plans may incur charges. See the [Cloudflare pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/) and [REST API setup](https://developers.cloudflare.com/workers-ai/get-started/rest-api/) guides. Keep tokens in Supabase secrets.

### Message and note management

Hold your own Hub message to edit or delete it. Edited messages show an Edited label. Note uploaders and cohort admins can delete shared notes from their course folders. The collapsed channel rail uses course and study-group icons.

Apply `supabase/migrations/0007_message_note_actions.sql` in the Supabase SQL Editor before using these actions. The migration adds the edit timestamp and permissions for message edits and note deletion.

### In-app document reader

Open notes with **Read** or tap a Hub attachment. The reader displays images and extracts text from PDF, DOCX, PPTX and TXT files. Text can be resized, edited as a personal copy and saved on the device. Private annotations are stored on the device. Edited course documents can be shared as a new Word file in the original course folder.

Deploy the reader function from the project folder with `npx supabase functions deploy document-reader`. PDF and Office text extraction requires an internet connection. The reader accepts files up to 20 MB and PDFs up to 150 pages. It does not preserve complex page layouts, render scanned PDF pages or support legacy DOC/PPT files. Convert these to a text-based PDF or DOCX/PPTX first. Audio and video still open externally.

### Compose documents

Open a course folder in Notes and choose **Compose document**. Select text or choose formatting before typing. The toolbar supports bold, italic, underline, font family, font size and three heading sizes. **Preview styles** shows the formatting. Drafts are saved on the device.

Choose Word or PDF, select a course folder or Hub channel, then confirm sharing. Announcement posting remains limited to reps and admins. PDF export uses built-in fonts and replaces characters outside its supported character set. Word retains Unicode text.

## Offline data and sync

### Phase C: practice quizzes

Open a course in Notes and choose **Practice quiz**. Quizzes use up to ten of your personal revision cards, with shuffled answer choices drawn from the deck. Add at least two cards with distinct answers to start. Each question shows feedback after selection, and completed scores appear in Recent results.

Quiz results are saved in the same private SQLite snapshot and cloud sync as revision cards. Quizzes work offline with the cards already on the device. The questions and distractors come from your cards, so check their accuracy before practicing.

### Phase B: revision cards

Open a course in Notes and choose **Revision cards** to create personal question-and-answer cards. Reveal each answer, then choose **Again** to keep it in today's queue or **Remembered** to schedule it for a later day. Repeated successful reviews double the interval up to 30 days. Cards can be deleted from the deck.

Revision cards are included in the student's existing private SQLite snapshot and cloud sync. They are available offline after the app has loaded the account. Cards are personal and are not shared with the class.

Each student's app snapshot is cached in persistent SQLite on the phone. Changes enter a SQLite outbox and sync to that student's Supabase account when a connection is available. The queue retries after network recovery and when the app returns to the foreground. This syncs each student's personal snapshots; shared chat and course notes are stored separately in cohort-scoped Supabase tables and private file storage.

## ATU DIT morning timetable

- Tuesday, 11 am–1 pm: DIT 103, Communication Skills — CIBT
- Tuesday, 1–3 pm: DIT 111, Principles of Economics — Great Hall
- Wednesday, 9 am–1 pm: Fundamentals of ICT — Fashion Lab (in batches)
- Wednesday, 1–5 pm: Principles of Programming — Fashion Lab (in batches)
- Friday, 11 am–1 pm: DIT 107, ICT System Support — CIBT
- Friday, 1–3 pm: DIT 101, Introduction to Pure Mathematics — CIBT

The timetable does not provide codes for Fundamentals of ICT or Principles of Programming, so none are invented.

## Attendance room coordinates

Attendance requires foreground location permission, a fresh GPS reading, and presence within the configured radius during the check-in window (15 minutes before start through 15 minutes after end). The timetable PDF does not include GPS coordinates. An administrator must enter each lecture room's real latitude and longitude before attendance check-in works. The default radius is 100 m.

For official attendance, validate membership, time windows, and location on the server. Client-side GPS can be spoofed; a rotating room QR code or BLE signal would provide stronger in-room verification.







