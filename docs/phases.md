# Rewrite phases

The plan for building everything in `project-contract.md`, one phase at a time. Each phase: TDD, green tests + lint
before its one commit, then the owner's OK before the next phase starts. Sections in brackets point to the contract.
The backend (its local `main`, 68b7ccb since 2026-12-22; `upstream/main` 8ae1854 before) is the only reference for API shapes. The
old app was not read for these phases; its look came later ("The first app's look", at the end).

**Stack (decided in phase 0, kept for all phases):** Expo SDK 58, TypeScript (strict), pnpm, turbo, Expo Router
(file-based navigation), TanStack Query (server data, caching, polling), Zustand (small app state: session,
settings), `jest-expo` + React Native Testing Library, ESLint. Tests live in `tests/`, beside `src/`, as in
realestate: `tests/unit` (logic), `tests/ui` (screens rendered and tapped, `fetch` faked by `tests/utils/api.ts`,
no server), and launch checks in GitHub (the built app opened on an Android emulator and an iOS simulator). Every command runs through turbo: `pnpm lint`, `pnpm typecheck`, `pnpm test`,
`pnpm build` (JS bundle export), and `pnpm check` for all four. Installable builds come from GitHub Actions
(Android APK, Android AAB, iOS IPA), started by hand. Native features (mic streaming, foreground service,
background audio) need a real build, not Expo Go.

**Done means, for every phase:** tests for the phase's logic and behaviour pass; lint and the full test suite pass;
the screens work on an Android device or emulator against the real backend where the phase talks to the
server; no old-app code used.

---

## Phase 0: Foundation
Contract: 0, 15.
- Folder layout, TypeScript, turbo, Expo Router, ESLint, Jest + RNTL set up (tests/unit, tests/ui, tests/utils).
- Arabic RTL forced on both platforms; Changa (or the chosen) font loading.
- Design system: colours for dark and light themes, spacing, type scale, radius; base components (button, text field,
  card, sheet, dialog, toast, empty state, loading, error state).
- Config: API base URL per environment (dev / production) from env, not hard-coded.
- API client: base URL, JSON, timeouts, cancel, upload/download with progress, the error → Arabic message mapping (15).
- Arabic date / number formatting helpers.
- GitHub repo with CI (`pnpm check`) and hand-started build workflows: APK (+ emulator copy), AAB (signed, main
  only), unsigned iOS archive + IPA (+ simulator app); Android and iOS launch checks open those copies.

## Phase 1: Login and session
Contract: 2, 3.
- Splash + session restore; login (email, password, device id + device name); remember email only.
- Token storage (secure storage), refresh with one refresh at a time, auto logout when refresh fails.
- Device-bound help dialog with "copy message for the admin"; disabled account / group messages.
- Logout (confirm); change password.
- Load permissions and my group; role-based routing to the three homes (empty placeholders for now).
- Done, following the backend where the contract differs: a new password needs **8** characters (backend
  `ChangePasswordDTO`), not 6; the backend never refuses a login for a disabled group, so there is no
  disabled-group message yet; removing the push token at logout waits for push (phase 14).

## Phase 2: App shell and shared field tools
Contract: 2, 4, 16.
- User shell tabs (hidden by permission), admin and super-admin homes, side drawer per role.
- Subscription banner, no-internet screen/banner, permission-denied explanations.
- Plate input (free text + boxes) and plate normaliser (letters, digits, Arabic-Indic digits, spoken words, API form).
- Location guard: fresh accurate fix, GPS-off / permission dialogs, open settings.
- Alerts: wanted sound (plays in silent mode), vibration patterns (strong, light, gentle, countdown).
- File helpers: save to device / share, Arabic file names with dates; pagination, pull-to-refresh, search box.
- Done. Colours changed to black, white and green (owner, 2026-12-05); red only for wanted / destructive, amber for
  warnings. Plate rules copied from the backend's `PlateNormalizer` (including English plate letters). The admin's
  tabs are the four work areas (team and profile in the menu); the super admin's are groups, admins, users, system
  (recording and check in the menu) (changed 2026-12-21, as in the first app).

## Phase 3: Check files and data files
Contract: 8.1, 8.2, 2 (row limits).
- Check files: list, search/filter, upload (Excel/CSV, ≤ 50 MB, progress, cancel), set active / deactivate, replace one
  bank's plates (bank list + file, result summary), download/share, delete.
- Data files: list, on/off, drag to reorder, read-only / not-allowed badges, capacity usage, upload (password,
  ≤ 200 MB, progress, cancel, import-status polling, duplicate name → rename and re-upload), append, download, delete.
- These come early because live check, recording and sorting all depend on them.
- (Since 2026-12-22 check files are on the live-check page and data files on the sorting page, reordered by dragging.)
- Done, following the backend: "mine" is matched by the
  owner's name, since the list sends no owner id; an append keeps the file "Completed", so its end is seen by the row
  count or a new import error; a new check file becomes the active reference by itself (server rule); any member may
  switch the active reference (the route has no permission policy).

## Phase 4: Manual check and live-check history
Contract: 5 (manual check, history).
- Manual check card with result dialog (wanted / clean) and alerts.
- History: sessions list, expandable session plates (paged, search), all-plates tab with filters, edit plate row
  (row vs whole-session scope), delete row, stop active session, delete one / all, Excel exports (single, multi-select,
  all), convert to data file (new or append).
- Everything here is plain REST, so it is built and tested before the hard real-time part.
- Done, following the backend: the manual check is blocked while no check file is active (the server would answer
  "clean" for every plate); search and the wanted/clean filter work on the loaded page (the list endpoints page but
  do not search); "stop an active session" moves to phase 5, because only the live-check hub can stop one (no REST
  route); the combined Excel is a POST, so the app reads the reply and writes the file itself.

## Phase 5: Live check, real time
Contract: 5 (before starting, running, each plate).
- SignalR connection to `/hubs/live-check` with JWT; start / stop; events (started, plate checked, stopped, AI
  disconnected, error); start timeout.
- Microphone PCM16 16 kHz mono streaming in ~200 ms chunks (native module), screen awake, Android foreground service,
  screen locked keeps working; refuse during phone calls.
- Location updates during the session; network quality pill (type + ping); bounded audio buffer and auto reconnect.
- Plates list (cards / table), wanted alert, search, copy, open location, clear screen, export; plates survive an app
  restart; auto-stop after 10 minutes with no plate.
- Tested on a real phone against the real backend and AI pod (owner present for the live test).
- Built 2026-12-05, unit- and screen-tested; **the live test on a phone with the owner is still to do** (owner: build
  first, test later). Owner decisions: our own native module for the Android foreground service
  (`modules/carfind-foreground`, notification "CARFIND: تشييك لحظي نشط"); no phone-call detection (a busy microphone
  gives its own message). Following the backend: a dropped connection makes the server close the session, so after a
  reconnect the app starts a new session and sends the audio it held (about 10 s, oldest dropped first); a new session
  starts on a clear screen. Audio uses expo-audio's native PCM stream, resampled to 16 kHz mono in JS. Not proven
  without a device: the screen-locked behaviour, and iOS location updates while locked (iOS keeps the app running for
  the audio, but may pause GPS updates; the last position is still used).
- Rebuilt in the first app's look 2026-12-22 (UI phase 9): one table of all plates instead of cards / table and a cleared
  screen, a floating voice panel, the wanted popup, calls and running recordings refused before starting, and one new
  session by itself when the AI service drops (on a fresh connection: the server clears the old one's state after it
  has sent `AiDisconnected`, which would take a session started on the same connection with it).

## Phase 6: Recording sessions
(Since 2026-12-22 the page follows the first app: one round button, plates typed in before or during a recording, and
the details stay on the phone between visits.)
Contract: 6 (recording, upload, sessions list, details, plates).
- Session info form, GPS tracking (auto every N s / manual pin), points with audio offsets.
- AAC recording, 5-minute cap with 4:00 warning and countdown, pause/resume, auto-pause on incoming call, foreground
  service.
- Recordings kept on the phone until uploaded; background upload (create → GPS points → complete → status polling);
  pending recordings banner "upload all"; matched-plates popup; finish from an existing audio file.
- Manual plate insertion during a session (wanted result pauses recording).
- Sessions list (search, status filters, counts), details, plates, retry, edit district/street, append to data file,
  audio play/download/share, Excel, delete one / selected / all.
- Built 2026-12-05, unit- and screen-tested; not yet tried on a phone (the first APK build also compiles the native
  module). Following the backend: the server session is created at upload time (create → points → complete), so a
  recording made offline waits on the phone and each upload step is remembered and resumed; the server's duration is
  measured from that moment. A manual plate during a recording is its own one-plate session on the server
  (`/recording-sessions/manual-check`). Call detection without new permissions: Android reads the audio mode
  (ringing / in call / VoIP), iOS uses CallKit's call observer, both added to `modules/carfind-foreground`. Recording
  keeps going with the screen locked through expo-audio's own background recording, which on Android shows its own
  small "Recording audio" notification next to ours ("CARFIND: تسجيل ميداني نشط", which also keeps GPS running).
  Sharing several audio files at once is not possible (the share sheet takes one file): "save selected / all audio"
  copies them into one folder on Android and opens the share sheet per file on iOS.

## Phase 7: Recording archive
(Since 2026-12-22 on the recording page itself, with the recordings; the separate page and the quick-add sheet are gone.)
Contract: 6 (archive).
- Archive table, search, edit row (row vs session scope), delete row, quick-add plate, clear all, export/share,
  convert to data file.
- Built 2026-12-05, screen-tested: the second tab of "التسجيلات السابقة". The server pages without searching, so
  search and the wanted/clean filter work on the loaded page. The server has no archive insert: quick-add goes through
  `/recording-sessions/manual-check`, which checks the plate and archives it with the current position; that route
  requires the district and street, so the form asks for them too. An edit sends the whole row (the server writes every
  field); the "whole recording" scope shows only for rows that came from a recording.

## Phase 8: Sorting: start a job
Contract: 8.3.
- Filter type New / Full; referral file (pick, or opened from another app) → inspect → sheets, plate column per sheet,
  referral columns, historical columns, password → upload; paste plates with live count + preview; sort the active check
  file; sort a certificate batch (latest or picked; removed 2026-12-21); preconditions with clear messages; job
  status polling; latest-job card.
- "Open with" from other apps (Android intent / iOS document types) routes the file here.
- Built 2026-12-05, screen-tested; "Open with" not yet tried on a phone. Following the backend: pasted plates are
  sent one per line (the server splits on lines only); the referral sheets, plate columns and columns to show go as
  indexed form fields; the file password goes in the inspect query. An encrypted file fails inside the server's Excel
  reader as a 500 whose error text names the password, which the app reads to ask for it (`ApiError.serverErrors`).
  Sorting the active check file takes no filter type (the server has none for it). "Open with" is the VIEW intent and
  iOS document types for Excel/CSV: the file waits on the sorting screen behind "استخدام الملف", named from its type
  when it has no extension (the server checks it). Android's "Share" to the app is not handled (it needs a native
  share-intent module). The latest-job card hides on "إخفاء" (the job itself stays for phase 9's history).

## Phase 9: Sorting: results and history
Contract: 8.4. (Since 2026-12-22 results open inside the job's card; the separate results page and the list view are gone.)
- Job list (paged) with stats; results as an interactive spreadsheet (zoom, hide/show columns, duplicate colouring) and
  as a list; unmatched tab; search, copy, open location.
- Edit historical record, remove from result / delete from data file, append all to the check file under a bank name,
  WhatsApp share, exports (full / matched / unmatched / combined from multi-select), delete one / all.
- Built 2026-12-05, screen-tested: the sorting tab has two tabs, "الفرز" and "سجل الإحالة"; results open on their
  own page ("نتيجة الفرز"). Following the backend: the record edit writes every field, but a result row carries only
  the job's chosen data columns, so the edit is offered only when the job shows all seven (the default) and nothing
  hidden gets blanked. Duplicates are marked with the server's palette (the Excel report's colours) as a stripe on
  the row, readable in both themes. The stats strip counts all jobs, and the running jobs and uploaded plates of the
  page shown (the server sends no totals for those). Unmatched plates and job list search/copy work on the page shown.

## Phase 10: Maps
Contract: 9.
- Map sources Latest / My pins / Uploaded file; upload / replace / delete map file (role-limited).
- Markers with clusters, my location, zoom, fit all; car card (copy, open in maps/navigation).
- Results list with search, "on map / without coordinates", nearest-by-road sorting with fallback.
- Decide the map provider and routing service at the start of the phase (ask the owner).
- Built 2026-12-05, screen-tested; not yet seen on a phone. First on Google Maps (react-native-maps, with a key);
  since 2026-12-21 OpenStreetMap tiles drawn by MapLibre (@maplibre/maplibre-react-native), no key, like the first
  app. The tile requests name the app in their User-Agent, as OpenStreetMap's tile rules ask. Routing (owner left it to me): the OSRM public server, free and keyless, one table request per 50 cars, with
  the straight-line estimate (×1.3 at ~35 km/h, marked "تقريباً") when it fails; only coordinates are sent. Markers group
  cars at the same spot (about a metre). "My pins" are the latest results whose recorder is the signed-in user's name.
  The map file's sheet list reuses the referral inspect route (the maps API has none).

## Phase 11: Lease certificates (removed 2026-12-21)
Contract: 10. The owner cut certificates from the mobile app; everything below was deleted, with react-native-pdf
and react-native-blob-util. Kept here as history.
- Certificates list (search, filters, include indexed, paged), card, detail, PDF viewer (pages, download, share).
- Batches list, latest batch banner, sort a batch.
- Admin / super admin Drive tab: status, sync now, sync details, live Drive check, rebuild index, retry one / failed
  (with stuck), manual edit.
- Built 2026-12-05, screen-tested; not yet seen on a phone. Owner's rule: the Drive tab, retry and manual edit are the
  super admin's only; an admin sees exactly what a user sees (the backend still allows Admin, the app does not show it).
  "By batch" starts on the latest batch (server scope `latest-batch`) and lists the latest 20 to pick from; "today" sends
  the phone's time-zone offset. The PDF is downloaded once from `.../view` into the cache and shown with react-native-pdf
  (with react-native-blob-util, its required peer); saving and sharing use that same file, since `.../download` sends
  the same bytes. The list item has no "edited" flag, so "مُعدلة" shows in the detail only. The server's own success
  messages are not passed through by the client, so the app shows the same texts itself.

## Phase 12: Admin team tools
Contract: 11.
- Members list (search, paged), detail, edit, remove from group, reset device.
- Member permissions and sortable data files.
- Group and per-member matched plates (source filter, search, table, details).
- Member locations: request snapshot (cooldown), map + unavailable list; and on every phone the quiet
  `/hubs/member-location` responder (`LocationRequested` → `ReportLocation` / `ReportUnavailable`).
- Admin & group overview.
- Built 2026-12-05, screen-tested; not yet seen on a phone. Only phones signed in as User keep the member-location hub
  connected (the server asks the active members of the admin's group, never the admin); a phone answers only when
  location permission is already granted and location is on (no prompt), with a fresh fix within 6 s or the last known
  one (up to 2 minutes old), else "unavailable". It reconnects 30 s after a drop. Matched-plate search runs on the
  server, which searches plate, member and recorder (not the vehicle); the source tabs and their counts cover the page
  shown. The cooldown's seconds come from the server's 429 message. The member's data-file list is the group's data
  files; with none selected the member cannot sort.

## Phase 13: Super admin
Contract: 13.
- Overview counts; admins (create, edit, activate/deactivate, reset device, features, subscription); users (filters,
  KPIs, create with permissions, edit, activate/deactivate, reset device, features, permissions + sortable files, group
  assign/move/remove, data row limit, delete with transfer report); groups (filters, KPIs, create, edit, activate /
  deactivate, assign admin, row limit, delete when empty, group details and members).
- Subscription sheet (quick months with preview, exact date+time, unlimited).
- Built 2026-12-05, screen-tested; not yet seen on a phone. Where the backend differs from the contract, the backend wins:
  passwords need 8 characters (not 6); a new group needs an admin (not optional); user search covers name, email and
  group on the phone. The super admin sets a user's permissions only when creating them: the permission and
  sortable-file routes (`/api/admin/users/{id}/...`) are for Admin only, so editing them later and the sortable files are
  not in this phase. The lists have no server filters or counts, so each tab loads its whole list (pages of 100) and
  filters, counts and pages on the phone; the System page counts from the same lists. The exact subscription date is
  picked from the app's own calendar and clock (phone time).
- Since 2026-12-22, from the backend's `main`: hand a group to a member, admin to user and user to admin, files and usage
  of a group or account, delete an admin without a group, a notification to everyone.

## Phase 14: Profile, settings, guidelines, push
Contract: 12, 14.
- Profile (info, subscription, permissions explained, my matches, change password, logout).
- Settings (theme, sound test, vibration test, push on/off, GPS status, app info).
- Guidelines written fresh per audience, searchable, expand/collapse.
- FCM: permission, token register/remove, foreground toast, background notifications, channel.
- Built 2026-12-05, screen-tested; not yet seen on a phone, and push not yet seen at all. Owner's choice: the Firebase
  app config comes from GitHub secrets (`GOOGLE_SERVICES_JSON_BASE64`, `GOOGLE_SERVICE_INFO_PLIST_BASE64`), written to
  the git-ignored `firebase/` folder before prebuild; without them that build has no push (settings says so) and
  React Native Firebase stays unconfigured. Library: React Native Firebase (app + messaging 27.2.0), needed because
  the server sends through FCM and iOS needs a real FCM token; with the iOS file the build switches to static
  frameworks and adds the APNs entitlement and remote-notification mode (iOS not yet built with it). The Android
  channel "تنبيهات CARFIND" is created by our own native module and set as FCM's default in `firebase.json`. The
  token is removed from the server before logout and when push is turned off; a previous "off" is kept. The
  backend's login reply has no email, so the profile shows the email typed at login (kept in the saved session).
  "My matches" are the wanted plates of the current live session on this phone.

## Phase 15: Hardening and store release
Contract: 0, 18.
- Full pass on real Android and iOS devices: every role, every permission combination, weak network, GPS off,
  permission denied, long sessions, battery behaviour, light/dark, small and large screens, accessibility labels.
- Performance (long lists, big tables), app size, crash reporting (if the owner picks a tool).
- App name, ids, icon, splash, store listings (owner decides every public-facing text), privacy texts, signing,
  production base URL over HTTPS, production builds from the AAB / iOS workflows, submission to Google Play and the App Store.

---

## The first app's look (2026-12-21 and 22)

The owner asked for the first app's whole interface on this app's logic. 16 steps, one commit each: certificates removed,
map engine, shared parts, shell and login, sorting, results and history, recording, recordings and archive, live check,
check files, maps, account, group admin, super admin (two steps), final pass.
- Layout, words, icons, colours, sounds and vibrations follow the first app; its faults and its API calls do not.
- Wanted plates are green and clean ones grey (owner); on the map wanted stays red.
- Final pass: every text colour reaches 4.5:1 on every background it is used on, in both themes, except the brand
  green in light (about 3:1), which the owner chose for buttons, icons and big text. Lists of cards are paged; long tables draw only the rows in view.
- Seen on a phone (2026-12-22, Android 13, debug build 43 "CarFind Dev", made-up data): the main pages and popups of
  the field user, group admin and super admin in light, beside the first app's photos; dark as a sample.
  - Worked there: typing and the keyboard, the plate boxes, sideways tables, dragging files, the player, recording with the
    live wave, a live check with its wanted popups, location, the nearest car, the map, team locations, the calendar.
  - Fixed there: the chosen tab's highlight turned square after coming back to a tab (same guard on the round record button); Android's
    small switch became the first app's wide one; typed letters showed over the plate boxes; filter chips were cut in half over a
    long list; emails and some values sat on the wrong side; the plate count in the archive was squeezed; card actions broke
    onto a second row; raised badges; the "delete all" cancel label wrapped; the hour stood on the right of the minutes; back
    left the map instead of closing the open card; "not connected" showed before the first measurement; the hint offered
    dragging with one file; a dragged card slid over a file that cannot move.
  - Fixed in the logic: reordering your own files numbered them from 1, ahead of colleagues' files; they now share out the places they already hold.
- Vibration confirmed by the owner. The wanted alarm was not heard: the media volume was at 0 during that check, and the app
  played it on the media channel. Since build 45 Android plays it on the alarm channel, as the first app did (ringer
  silent or media down no longer mutes it; the phone's alarm volume does). iOS keeps the player, in silent mode too.
- The map's free servers, rechecked against their rules (2026-12-22): the right tile address, the app's name on every tile
  and routing request, normal caching, no bulk download, and the "© OpenStreetMap contributors" credit always in sight.
  They promise nothing and may block an app without notice: then the map is blank (pins and lists still work) and
  distances are straight-line estimates. Before many people use the app, or if it is sold, move to a paid or own server
  (the addresses are `OSM_STYLE` in `MapCanvas.tsx` and `OSRM_URL` in `routing.ts`).
- Not checked yet: iOS; the offline screen; hearing the alarm; picking and uploading files; opening a file from another app;
  push; a locked screen; the real server and AI with this design. Popups not opened on the phone: creating accounts,
  promote and demote, row limit, file usage, converting and editing the archive. Fixed but not seen again there: the
  "delete all" cancel button, the selected-count badge in the sorting history, the hint with one file, the side of the
  values in the wanted popup, check-file details and team-location list, and back on the team map.
- Open choice: the "resume" button is brown for easier reading; the first app's was orange.

## New brand: رصد / Rasd (2026-12-26)

The owner asked for a completely new brand and identity that keeps the UX, and left the choices to me. Only the look
and the name changed: layouts, flows, sounds, vibrations and timings are as before.

- Name: **رصد / Rasd** ("spotting, keeping watch"; the drawer already called the app "منظومة الرصد والفرز الميداني").
  Wordmark RASD, tagline "RECORD • CHECK • LOCATE • SORT" and the Arabic one as before. One place: `src/config/brand.ts`,
  read by `app.config.ts` (the name under the icon; the debug app is "Rasd Dev"), the splash, login, drawer, the
  device-reset message, the battery help, the push channel's name, the recording and live-check notifications and the
  map's User-Agent. Not renamed, on purpose: the package id `com.bittech.carfind` (installed apps keep updating), the
  link scheme, the slug, the Xcode name, the push channel id `carfind_alerts`, the native module's name, and
  `SERVER_TITLE` (the backend's own default title for broadcasts, "CarFind").
- Look: road signage for outdoor work. Dark "asphalt" (warm near-black) with signal orange `#FF6A13` that glows a
  little; light "concrete" (warm off-white) with a burnt orange `#C84300`, deep enough for white text. Warm stone
  greys for text. As before, light colours are deep with white text on them and dark colours bright with near-black
  text on them. Every text colour reaches 4.5:1 on the surfaces it sits on (checked by a script, both themes).
- Meanings kept: green = a wanted plate in lists and success, grey = clean (owner, 2026-12-21); crimson = destructive,
  errors and a wanted plate on the map; yellow = warning; teal, blue, purple and pink stay as accents.
- Shape: tighter corners, like signs: 8 / 10 / 12 / 18 (were 10 / 14 / 16 / 22).
- Font: IBM Plex Sans Arabic (SIL Open Font License, `assets/fonts/OFL.txt`) in Regular, Medium, SemiBold and Bold,
  replacing Changa. Plex has no ExtraBold, so each weight name moved one step lighter. Plex is 1.5 em tall, so the two
  biggest line heights grew (display 46 → 48, hero 56 → 60).
- Mark: a scope reticle (a ring, four ticks, a centre dot) in signal orange. The icon on asphalt, the Android adaptive
  icon with a monochrome layer, the splash (concrete in light, asphalt in dark), the favicon and the in-app logo
  (a soft glow on dark) are all drawn by `scripts/brand_assets.py`, which can draw them again. Until now
  the icon and splash were still Expo's default pictures.
- Not seen on a phone yet (the phone was not connected): the new font in every screen (long Arabic lines could wrap
  differently), the colours outdoors, and the icon on a home screen. The icon, splash and the notification's fallback
  title need a new native build; the colours, font and names also show in the debug app through Metro.

## Order and dependencies

0 → 1 → 2 → 3 → (4 → 5) → (6 → 7) → (8 → 9) → 10 → 11 → 12 → 13 → 14 → 15

- 4 needs the active check file (3); 5 builds on 4's plate model and alerts (2).
- 6 and 7 need data files (3) for "append / convert".
- 8 needs data files and check files (3).
- 10 reads sort results (9). 12 and 13 can move earlier if the owner wants admins working sooner.

## Before the phases that need them, ask the owner
- Phase 0 (answered 2026-12-05): builds through GitHub Actions in a public repo, like realestate and tawsela.
- Phase 5: a test session on the live AI pod .
- Phase 10 (answered 2026-12-05): Google Maps on both platforms; routing left to me (OSRM public server).
- Phase 15: app name, package/bundle ids, icon, store texts, production domain, crash reporting.
