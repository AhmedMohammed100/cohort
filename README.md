# Cohort Hub

A mobile-first Expo / React Native app for the Diploma in Information Technology morning class at Accra Technical University. It includes the supplied class timetable, lecture-room proximity check-in, assignments, notes, and class channels.

## Run locally

Use Node.js and pnpm:

```sh
pnpm install
pnpm start -- --clear
```

Scan the Expo QR code with Expo Go. Expo SDK 58 includes SQLite in Expo Go. Keep `.env` on your machine; it is ignored by Git.

## Supabase setup (required for real accounts and cloud sync)

1. Create a Supabase project.
2. In Supabase **SQL Editor**, run [supabase/migrations/0001_initial.sql](supabase/migrations/0001_initial.sql).
3. In the inserted `public.cohorts` row, change `CHANGE_THIS_INVITE_CODE` to a private invite code for your class. Share that code directly with classmates.
4. Copy [.env.example](.env.example) to `.env`. Fill in the project URL and the project's publishable key (the mobile app must never contain a service-role key).
5. Restart Expo with `pnpm start -- --clear`.

The app uses Supabase Auth email/password sign-up and sign-in. New accounts need the class invite code. If email confirmation is enabled in Supabase, confirm the email first, then sign in with the same invite code. The signed-in account can read its own membership and saved snapshot. To appoint the first admin after that account joins, run an update in Supabase SQL Editor setting its `cohort_members.role` to `Cohort admin` (look up the account UUID in Authentication → Users). The role unlocks the room-coordinate editor; students cannot change it.

## Offline data and sync

The signed-in account's app state is cached in a persistent SQLite database on the phone. Each change is placed in a SQLite outbox and uploaded to the account's `user_snapshots` row when a connection is available. The queue is retried on network recovery and when the app returns to the foreground. The profile shows the latest sync result. Clearing app storage removes the local copy; after sign-in it can be downloaded again from Supabase.

The initial timetable comes from the supplied ATU DIT morning timetable:

- Tuesday, 1–3 pm: DIT 111, Principles of Economics — Great Hall
- Wednesday, 9–11 am: DIT 103, Communication Skills — Great Hall
- Wednesday, 11 am–1 pm: Fundamentals of ICT — Fashion Lab (in batches)
- Wednesday, 1–5 pm: Principles of Programming — in batches
- Friday, 11 am–1 pm: DIT 107, ICT System Support — Great Hall
- Friday, 1–3 pm: DIT 101, Introduction to Pure Mathematics — Great Hall

The timetable does not provide course codes for Fundamentals of ICT or Principles of Programming, so none are invented.

The offline outbox currently syncs each student's personal app snapshot to that student's account. Shared class-wide realtime messages, shared assignments, and course content uploads need their own cohort-scoped tables and policies before classmates will see one another's changes.

## Attendance room coordinates

Attendance requires foreground location permission, a fresh GPS reading, and that the student is within the configured radius during the lecture check-in window (15 minutes before start through 15 minutes after end). The timetable PDF does not include GPS coordinates. A class administrator must enter the real latitude and longitude for each lecture room in the app before attendance can be marked. The default radius is 100 m and can be adjusted for a room.

For official attendance, validate membership, time windows, and location on the server. Client-side GPS can be spoofed; a rotating room QR code or BLE signal would provide stronger in-room verification.
