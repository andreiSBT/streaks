# Streaks

A small habit tracker. Add habits, tick them off each day, and keep your streaks going. One Expo / React Native codebase runs on iOS, Android, the web and the desktop (Electron).

Data is stored on the device (AsyncStorage, or localStorage on web and desktop). There is no account. The only server is the small web-push service for website reminders (below), and it never sees habit names or history.

## Run it

```bash
npm install
npm start            # Expo dev server: press i (iOS), a (Android) or w (web), or scan the QR code with Expo Go
npm run web          # web in the browser
npm run desktop      # builds the web export, then opens it in Electron
npm run desktop:dev  # Electron pointed at a running dev server (`npm run web` first) for live reload
```

## Checks

```bash
npm test             # streak, schedule, history, insights, settings and reminder logic (node:test)
npm run typecheck
npx expo lint
```

## Features

- **Schedules:** every day, chosen weekdays (other days are rest days), or N times a week (streaks count weeks). Set when creating a habit (More options) or later on its page.
- **Skip days:** long-press a habit's circle, or use "Skip today", to pause a streak without breaking it.
- **Count goals:** e.g. 8 glasses of water; tap to count up, the day completes at the goal.
- **Milestones:** a celebration at 7, 30, 100 and 365 days (4, 12, 26, 52 weeks), plus badges on each habit.
- **Archive:** hide a habit from the daily list but keep its history; restore any time. Archive and delete both show an Undo bar.
- **Insights:** weekly completion trend, best day of the week, and a per-habit table.
- **Reorder:** drag habits by their handle (or use the arrow buttons).
- **Icons:** an optional emoji per habit, shown on cards, in insights and in reminders.
- **Full history:** each habit's calendar pages back 12 weeks at a time, so any past day can be fixed.
- **Reminders:** a daily summary of what's left, and an optional reminder per habit. Both stay quiet on days with nothing to do (all done, skipped or resting). They arrive with the app closed on every platform:
  - iOS/Android: one-time OS notifications, planned up to 30 days ahead and re-planned whenever habits change.
  - Website: web push from a Vercel function on a 15-minute schedule. iPhone/iPad need Add to Home Screen first.
  - Desktop: closing the window hides it; the app keeps running (tray icon on Windows/Linux, Dock on macOS) and can open at login.
- **Settings:** theme; last-7-days strip on cards; finished habits kept in place, moved to the bottom or hidden; habits not due today shown or hidden; week starts on Monday or Sunday; milestone celebrations; haptics (phones).
- Plus: personal-best badges, backup export/import, browser tab titles per screen.

## Layout

| Path | What it is |
| --- | --- |
| `src/app/` | Expo Router screens: `index` (home), `habit/[id]` (details), `insights`, `reorder`, `archived`, `settings`, `_layout` (navigation, celebration, undo bar) |
| `src/store.tsx` | Shared state, persistence, undo, backup import/export |
| `src/settings.ts` | Settings, defaults and validation of saved settings |
| `src/homeList.ts` | Which habits the home screen shows, and in what order |
| `src/types.ts` | `Habit` and `Schedule` types |
| `src/schedule.ts` | Streaks, completion, milestones and "today" state, respecting schedules, goals and skips |
| `src/habitOps.ts` | Pure edits to a habit's history (tick, count, skip) and data validation |
| `src/insights.ts` | Aggregates for the Insights screen |
| `src/dates.ts` | Day keys, calendar helpers and the week-start setting |
| `src/reminderPlan.ts` | Which reminders to send and when (pure, shared by every platform) |
| `src/reminders.ts` | Delivers the plan: OS notifications on phones (`notifications.native.ts`), web push on the website, in-app timers on desktop |
| `src/webPush.ts`, `public/sw.js` | Website push subscription and the service worker that shows reminders |
| `api/` | Vercel functions: `push.ts` (subscribe/update/unsubscribe) and `send-reminders.ts` (scheduled sender); logic in `api/_lib/core.ts` |
| `src/backup.ts` | Export and import: files on web and desktop, share sheet or paste on mobile |
| `src/components/` | `HabitCard`, `Heatmap`, `BarChart`, `ScheduleEditor`, `IconPicker`, `Celebration`, `UndoToast`, `Toggle`, `Icon`, and shared `ui` pieces |
| `src/haptics.ts` | Tap and success haptics (native only, follows the Haptics setting) |
| `src/theme.ts` | Light and dark palettes, chosen by the theme setting |
| `desktop/main.cjs`, `desktop/preload.cjs` | Electron shell: serves `dist/` through an `app://` protocol, runs in the background, open at login |

## Shipping

- **Mobile:** `npx eas-cli@latest build` (set the real `bundleIdentifier` / `package` in `app.json` first; they are placeholders now).
- **Web:** deployed on Vercel (`vercel.json`); pushes to `main` deploy automatically. Website reminders need:
  - an Upstash Redis database connected to the project (sets `KV_REST_API_URL` / `KV_REST_API_TOKEN`),
  - `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT` (an https URL); generate keys with `npx web-push generate-vapid-keys`.
  Without them the site still works; reminders then only arrive while it's open. Run locally with `npx vercel@latest dev` (put the same variables in `.env`).
- **Desktop installers:** add a packager such as electron-builder or Electron Forge to make `.dmg` / `.exe` files.
