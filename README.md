# Cohort Hub

A mobile-first Expo / React Native app for the Diploma in Information Technology morning class at Accra Technical University. It includes the supplied class timetable, lecture-room proximity check-in, assignments, notes, and class channels.

## Run locally on Windows

Open PowerShell and run these commands from the project folder:

```powershell
cd "$env:USERPROFILE\OneDrive\Desktop\cohort"
pnpm install
pnpm start -- --clear
```

If your terminal is already in the Desktop parent folder, use `cd cohort` first. The app scripts call the Expo CLI inside this project directly, so they do not depend on an Expo install or pnpm store under the parent Desktop folder.

Scan the QR code with Expo Go. SQLite and the glass navigation blur are supported in Expo Go. Keep `.env` on your machine; it is ignored by Git.

## Supabase setup (required for real accounts and cloud sync)

1. Create a Supabase project.
2. In Supabase **SQL Editor**, run [supabase/migrations/0001_initial.sql](supabase/migrations/0001_initial.sql).
3. In the inserted `public.cohorts` row, change `CHANGE_THIS_INVITE_CODE` to a private code for your class. Share it directly with classmates.
4. Copy [.env.example](.env.example) to `.env`. Fill in the project URL and the project's publishable key. Never put a service-role key in the mobile app.
5. Restart Expo with `pnpm start -- --clear`.

The app uses Supabase Auth email/password sign-up and sign-in. New accounts need the class invite code. If email confirmation is enabled in Supabase, confirm your email first, then sign in with that code. Accounts must belong to the cohort before the app opens. To appoint an administrator, update that member's `cohort_members.role` to `Cohort admin` in Supabase SQL Editor (look up the account UUID in **Authentication → Users**). Admins can then configure room coordinates.

## Offline data and sync

Each student's app snapshot is cached in persistent SQLite on the phone. Changes enter a SQLite outbox and sync to that student's Supabase account when a connection is available. The queue retries after network recovery and when the app returns to the foreground. This currently syncs personal snapshots; shared class-wide messages and content need cohort-scoped tables before classmates can see each other's updates.

## ATU DIT morning timetable

- Tuesday, 1–3 pm: DIT 111, Principles of Economics — Great Hall
- Wednesday, 9–11 am: DIT 103, Communication Skills — Great Hall
- Wednesday, 11 am–1 pm: Fundamentals of ICT — Fashion Lab (in batches)
- Wednesday, 1–5 pm: Principles of Programming — in batches
- Friday, 11 am–1 pm: DIT 107, ICT System Support — Great Hall
- Friday, 1–3 pm: DIT 101, Introduction to Pure Mathematics — Great Hall

The timetable does not provide codes for Fundamentals of ICT or Principles of Programming, so none are invented.

## Attendance room coordinates

Attendance requires foreground location permission, a fresh GPS reading, and presence within the configured radius during the check-in window (15 minutes before start through 15 minutes after end). The timetable PDF does not include GPS coordinates. An administrator must enter each lecture room's real latitude and longitude before attendance check-in works. The default radius is 100 m.

For official attendance, validate membership, time windows, and location on the server. Client-side GPS can be spoofed; a rotating room QR code or BLE signal would provide stronger in-room verification.
