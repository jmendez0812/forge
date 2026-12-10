# FORGE — Train · Fuel · Recover

An offline-first, installable personal training app for one user. Every morning it tells you exactly what to do today (train, eat, supplement, recover), makes logging take seconds, and proves progress with trend charts, honest projections and PR celebrations.

Offline-first and private: everything lives in IndexedDB on your device, with optional cloud sync (Supabase) to back it up and use it on more than one device. No tracking.

| Today                                   | Train                                   | Fuel                                  | Body                                  | More                                  |
| --------------------------------------- | --------------------------------------- | ------------------------------------- | ------------------------------------- | ------------------------------------- |
| ![Today](docs/screenshots/01-today.png) | ![Train](docs/screenshots/02-train.png) | ![Fuel](docs/screenshots/03-fuel.png) | ![Body](docs/screenshots/04-body.png) | ![More](docs/screenshots/05-more.png) |

| Plan                                  | Insights                                      | Shake lab                                       | Recover                                     | Health & Labs                             | Settings                                      |
| ------------------------------------- | --------------------------------------------- | ----------------------------------------------- | ------------------------------------------- | ----------------------------------------- | --------------------------------------------- |
| ![Plan](docs/screenshots/06-plan.png) | ![Insights](docs/screenshots/07-insights.png) | ![Shake lab](docs/screenshots/08-shake-lab.png) | ![Recover](docs/screenshots/09-recover.png) | ![Health](docs/screenshots/10-health.png) | ![Settings](docs/screenshots/11-settings.png) |

## Quick start

```bash
npm install
npm run dev          # http://localhost:5173
```

First launch seeds the program and asks you to confirm your name, current weight and start date. To explore the charts with data on day one: **Settings → Load sample history (demo)**.

### Scripts

| Script                            | What it does                                                    |
| --------------------------------- | --------------------------------------------------------------- |
| `npm run dev`                     | Vite dev server                                                 |
| `npm run build`                   | Type-check (`tsc -b`) + production build with service worker    |
| `npm run preview`                 | Serve the production build (test install/offline here)          |
| `npm run test`                    | Vitest unit tests (engine, data layer, session building)        |
| `npm run e2e`                     | Playwright smoke test (first launch → full workout → PR → tabs) |
| `npm run screenshots`             | Re-capture `docs/screenshots/*` via Playwright                  |
| `npm run lint` / `npm run format` | ESLint / Prettier                                               |
| `npm run icons`                   | Regenerate PWA icons from `public/logo.svg`                     |

First `npm run e2e` needs a browser: `npx playwright install chromium`.

**Debug overrides** (handy for testing deloads, banners, etc.): append `?date=2026-11-26&time=11:30` to any URL to pretend it's that day/time.

## Use it on your phone

FORGE is a static site: put the `dist/` folder on any HTTPS host, open it on your phone, and add it to the home screen. HTTPS is required — phones won't install an app or run it offline from a plain `http://` address.

1. `npm run build` → creates `dist/`.
2. Host it (free, pick one):
   - **Netlify Drop**: drag the `dist` folder onto https://app.netlify.com/drop.
   - **Cloudflare Pages**: Workers & Pages → Create → Pages → _Upload assets_ → drop `dist`.
   - **Vercel**: `npx vercel --prod` in this folder.
     Deep links work on all three (`public/_redirects` and `vercel.json` route every path to `index.html`).
3. On the phone, open the URL and install:
   - **iPhone**: in Safari, Share → **Add to Home Screen**.
   - **Android**: in Chrome, menu → **Install app** (or the in-app "Install FORGE" banner).
4. From then on, open FORGE from the home-screen icon, not a browser tab — on iOS they keep separate storage.

**Where your history lives:** in the phone's on-device database (IndexedDB) for that web address. It survives closing the app, reboots and app updates, and works fully offline. FORGE asks the browser to mark that storage as persistent; **Settings → Data** shows whether it's protected and when you last backed up.

It is lost only if you clear the site's data, remove the home-screen app, or lose the phone. So:

- **Settings → Export** every week or two and save the file to Files / iCloud Drive / Google Drive. Today shows a reminder once your last backup is more than 14 days old.
- **New phone or reinstall:** Settings → Import that file — everything comes back, photos included.
- Keep the same URL: data belongs to the address it was saved under, so changing hosts means export → import.

With cloud sync on (below), backups happen automatically and a new phone just signs in.

## Cloud sync

Optional. Sign in under **Settings → Cloud sync** and everything — logs, plan edits, settings, progress photos — is kept in a private Supabase database and stays in step across your devices. The app still works fully offline; changes queue up and upload when you're back online.

**How it works**

- Every local write is recorded in an outbox table in the same transaction (`src/db/outbox.ts`), so nothing is missed if the app closes mid-write.
- `src/sync/engine.ts` pushes queued changes, then pulls everything changed in the cloud since its last cursor (server timestamps). It syncs on sign-in, on app focus, on reconnect, ~2.5 s after an edit, and every minute while open.
- **First sync on a device:** the cloud copy wins, then anything only on this device is uploaded. A fresh install signing in can't overwrite your real history, and history from before you turned sync on is uploaded.
- **After that:** if the same item was edited on two devices, the last one to sync wins.
- Device-only settings (reminder bookkeeping, install banner, last-backup date) never leave the device.
- Photos go to a private storage bucket under your user id; the database holds only their metadata.
- Security: one table, `forge_records`, plus a `forge-photos` bucket, both with row-level security so each account can only read and write its own rows. The publishable key in the app can't read anyone's data without signing in.

**Setup** (already done for this repo's `forge` project)

1. Create a Supabase project and run the SQL in `supabase/migrations/` (SQL editor → paste → run).
2. Copy `.env.example` to `.env.local` and fill in the project URL and publishable key (Project Settings → API).
3. Rebuild (`npm run build`). The keys are compiled into the app, so set them before deploying.
4. In Supabase → Authentication → URL Configuration, set **Site URL** to your deployed address, so the confirmation email links back to the app.

**Signing up:** Create account sends a confirmation email (Supabase's built-in sender only sends a few per hour). Tap the link, then sign in. Sign-out keeps the data on the device.

Without the env vars the app builds as local-only, and Settings explains how to turn sync on.

## Architecture

```mermaid
flowchart LR
  subgraph UI["React UI (src/screens, src/components)"]
    Today --- Train --- Fuel --- Body --- More
  end
  UI -->|useLiveQuery| Hooks["hooks/useForge.ts<br/>useCore() snapshot, useClock()"]
  Hooks --> Derive["lib/derive.ts<br/>(pure, DB-shaped helpers)"]
  Derive --> Engine["engine/*<br/>pure TS, unit-tested"]
  UI -->|writes| Actions["db/actions.ts"]
  Actions --> Dexie[("Dexie / IndexedDB<br/>db/db.ts")]
  Hooks --> Dexie
  Seed["db/seed/* (versioned migration)"] --> Dexie
  Backup["db/backup.ts<br/>zod-validated export/import"] <--> Dexie
  UI --> Store["store/ui.ts (Zustand)<br/>toasts, rest timer, PR, palette"]
  SW["vite-plugin-pwa<br/>Workbox precache"] -.offline.-> UI
```

- **`src/engine/`** — all business logic as pure functions with no `any`: trend EMA + least-squares rate, honest projection with ±1 sd cone, phase detection, Plan Fitter, adaptive calories, readiness, double-progression + plate math, e1RM/PRs/volume, insights + weekly review, "I'm behind" reflow, streaks/adherence, grocery list, Navy body fat. Dates are calendar keys in the profile's timezone (`America/New_York` by default) — no UTC day-boundary bugs (tested at 11:59 PM → 12:01 AM, across DST).
- **`src/db/`** — Dexie schema, zod schemas (the TypeScript types are inferred from them and double as import validation), seed data, write actions, backup.
- **`src/lib/derive.ts`** — glue between DB rows and the engine (e.g. `buildSession`, `fittedPlan`, `insightContext`).
- **Routes are lazy-loaded**, so Today doesn't download Recharts (~210 KB gzipped JS for first paint).

## Editing seed data

Seed lives in `src/db/seed/` and runs once through a **versioned migration** (`SEED_VERSION` in `seed/index.ts`).

| File           | Contents                                                                    |
| -------------- | --------------------------------------------------------------------------- |
| `phases.ts`    | The 8 phase rows (dates, kcal, macros, gain bands, weight goals)            |
| `program.ts`   | 7-day split: exercises, sets × rep range, starting weights, supersets       |
| `exercises.ts` | 104-exercise library (muscles, equipment, cues, increments)                 |
| `nutrition.ts` | 6 shakes, 7-day meal plan (core/flex slots + ingredients), supplements      |
| `health.ts`    | Nov 2025 lab values (values/units/ranges only) and physician notebook items |
| `index.ts`     | Profile, migrations                                                         |

Most of this is also editable in the app (Settings, Plan → phases, Train → Programs, Supplements, Meal plan swaps). To ship a seed change to an existing install, add a `MIGRATIONS[2]` step and bump `SEED_VERSION` — migrations never touch your logs. For a clean slate: **Settings → Reset demo data**.

## Backup & restore

- **Settings → Export** downloads `forge-backup-YYYY-MM-DD.json` containing every table, with progress photos embedded as data URLs.
- **Settings → Import** validates the file with zod, shows a per-table diff (current vs incoming row counts), and replaces the database atomically after you confirm.
- Export → wipe → import round-trip (including photo bytes) is covered by `src/db/db.test.ts`.

## How the key numbers work

- **Trend weight**: EMA with α = 0.1; weekly rate = least-squares slope of the trend over 14 days.
- **Projection**: your real 4-week rate (clamped 0.2–1.2 lb/wk), ±1 sd of weekly rates for the cone. With no data it uses 0.5 lb/wk and says so. It is never pinned to Dec 31.
- **Plan Fitter**: core slots (breakfast, shake, lunch, dinner) are always in; it searches flex subsets (pre, post, night) × portion scale 0.85–1.15 (shakes are never scaled) to land within ±100 kcal while keeping protein ≥ 95%. In cuts the big shake becomes the lean shake and two lean protein add-ons are available.
- **Readiness**: sleep 30 / energy 20 / soreness 20 / stress 10 / yesterday's kcal ≥ 90% 10 / 7-day recovery 10. Missing inputs count as neutral and the card asks you to log them.
- **Progression**: all working sets at the top of the range at RPE ≤ 9 → +increment; majority of sets below the bottom twice → hold; three times → −10%. Warm-ups 50/70/85% rounded to real plates (45 lb bar; 45/35/25/10/5/2.5).

## Decisions where the spec was open

- **Phase 1 kcal "3,000–3,100"** is stored as 3,050. Phase macros are kept exactly as specified even though they don't sum to the kcal targets; kcal drives the fitter.
- **Block 3** is two rows: "Build to 160" (bulk, to Jun 13 2027) and "Cut/Shred" (Jun 14 → Aug 22 2027). The Plan screen offers "Start cut" when trend ≥ 158 lb (configurable), or any time by choice.
- **Goal weights**: happy 148 (end of Block 1), goal 160, stretch 168 (the 165–170 range).
- **Cut protein (210 g)** isn't reachable from the bulk meal plan alone, so the fitter may add an extra whey scoop / nonfat Greek yogurt in cut phases.
- **Barbell steppers move 5 lb** (the spec's plate set has no 1.25s); dumbbells/cables/machines move 2.5 lb.
- **Friday arms** are ordered as curl/triceps supersets; the runner hops between superset partners and only rests after the pair.
- **"Duplicate week"** is implemented as "copy this day to another weekday" (the program is a single weekly template).
- **Lab reference ranges** not given in the spec (CMP/CBC) use typical adult ranges and are editable per result.
- **Rapid-tap safety**: set rows update optimistically, a double-tap within 400 ms can't undo a set, and manual navigation cancels a pending auto-advance (both found by the e2e test).

## Known limitations

- **Reminders only fire while FORGE is open** (foreground or a backgrounded tab). True background push needs a server, which the no-backend requirement rules out; when notifications aren't permitted they appear as in-app banners.
- **Lighthouse scores were not measured** in this build environment. Installability (manifest, icons, service worker) and offline loading were verified manually against `npm run preview`.
- **iOS** installs via Share → Add to Home Screen (no install prompt event); `navigator.vibrate` is unsupported there.
- Units: kg display applies to body weight, charts and the runner; meal-plan and lab values stay in their native units.
- The "export weekly review" image is drawn on a canvas (PNG); PDF uses the browser's print dialog.
- Cloud sync is last-write-wins per item: if the same item is edited on two devices before either syncs, one edit replaces the other (it doesn't merge fields).
- Reset demo data, Import and Load sample history also apply to the cloud copy when sync is on (the confirmation says so).

## Health & safety

FORGE contains no peptide or hormone dosing, protocols or purchase guidance. Notes you type are stored as text only. Safety banners cover fever > 101 °F / vomiting (skip training) and unexplained abdominal pain (contact a clinician). Nothing here is medical advice — review labs and supplements with your physician.
