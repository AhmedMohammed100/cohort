# Cohort Hub

Cohort Hub is a mobile-first Expo app that brings a cohort's timetable, assignments, shared notes, and course conversations together. It also adds lecture attendance check-in: students can mark attendance only while near the configured lecture room during the allowed check-in window.

## Run locally

```sh
npm install
npx expo start --clear
```

Scan the QR code with Expo Go. For the demo, use invite code `CS2026`. Demo role selection is for previewing student, course rep, and cohort admin views; it is not authentication.

## Attendance setup

A cohort admin sets each room's latitude, longitude, and allowed radius in the Attendance tab. Check-in requests foreground location only when the student taps **Check in**. It checks distance and the class window (15 minutes before start through 15 minutes after end), and does not track location in the background.

This is an on-device MVP. Connect authentication and attendance validation to a backend before using it for official records; client GPS can be spoofed. Note files, realtime chat, and shared cohort data also need a backend integration for production use.
