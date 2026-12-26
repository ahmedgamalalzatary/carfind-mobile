# Project contract: CARFIND mobile app rewrite

Version 1, 2026-12-05. This is the only source for **what the app does**. The old Flutter app is never read again
(owner's rule, 2026-12-05). For **how to talk to the server** (exact request/response fields), read the backend
(`bank_System/backend`, newest copy: git ref `main`, 68b7ccb of 2026-12-20; owner, 2026-12-22). When this contract and the backend disagree
on an API detail, the backend wins; when they disagree on a feature, ask the owner.

## 0. Ground rules

**Owner's two rules (2026-12-05):**
1. Read only from the backend code, never from the old app.
2. The entire UI and logic will be changed to make them perfect. This contract lists **what** the app must be able to
   do (features, business rules, server behaviour). Screen layouts, flows, wording, limits and how things work inside
   the app are ours to redesign; anything here that describes the old app's look or wording is a hint, not a requirement.

- Expo (SDK 58), React Native, **TypeScript** (owner, 2026-12-05: the whole app and repo), pnpm, turbo. Android + iOS. Shipped through Google Play and the App Store
  (no OTA patching). A **new app id**, separate from the old app.
- Arabic only, right-to-left everywhere. Name رصد / Rasd (rebrand, 2026-12-26; `src/config/brand.ts`). Font: IBM Plex
  Sans Arabic (`assets/fonts/`). Logos in `assets/images/`; the icon and splash are drawn by `scripts/brand_assets.py`.
- Dark and light themes (user switch, remembered).
- Dates shown in Arabic 12-hour style with seconds: `الخميس، 2026/11/12 - 05:20:00 م` (ص/م). Numbers with thousands separators.
- TDD for logic and behaviour; one phase at a time; one commit per phase; green before each commit.
- Every server error becomes a clear Arabic message (section 15). Never show raw exceptions.
- Every destructive action asks for confirmation first. Every long action shows progress; uploads can be cancelled.

## 1. Glossary (business words)

| Arabic | Meaning in the app |
| --- | --- |
| باحث ميداني / مستخدم | Field user (role User) |
| مشرف / أدمن | Group admin (role Admin) |
| سوبر أدمن / المشرف العام | Super admin (role SuperAdmin) |
| مجموعة | A team: one admin + members; holds shared data files |
| ملف التشييك / ملف الفحص البنكي المجمّع (Check file) | Banks' list of **wanted** plates (bank name, vehicle type, chassis). Exactly one file is the **active reference** (مرجع نشط) that field checks compare against |
| ملف بيانات / الداتا (Data file) | **Historical sightings**: plates seen in the field, with vehicle type, district, street, GPS, time, notes, recorder. Sorting searches these |
| تشييك مباشر (Live check) | Speak plates into the phone; the server's AI hears them and checks each against the active check file in real time |
| تسجيل (Recording) | Record up to 5 minutes of spoken plates, then upload; the server transcribes it later |
| تفريغ | Upload + transcribe a recording ("discharge") |
| تشييك يدوي / إدراج يدوي (Manual check) | Type one plate to check it now |
| مطلوبة / مطابقة | Wanted / matched (plate is in the active check file) |
| سليمة / غير مطلوبة | Clean / not wanted |
| إحالة (Referral) | A list of plates from a financing body that we want to locate |
| فرز (Sorting) | Matching a referral list against the data files to find where those cars were seen |
| فرز جديد (New) / فرز كلي (Full) | New = skip plates already sorted before (recommended); Full = check against everything |
| أرشيف التسجيلات | Editable table of all plates transcribed from recordings |

Saudi plate: up to 3 Arabic letters + up to 4 digits, shown as `أ ب ج 1234` (letters spaced), sent to the API
compact (`ابج1234`).

## 2. Roles, permissions, account state

**Roles** (from login / token): `SuperAdmin`, `Admin`, `User`.

**Permissions** (`GET /api/Auth/me/permissions`; refresh on app start and when returning to the app):

| Permission | Allows |
| --- | --- |
| `canManageCheckFiles` | Upload / delete / export check files, list banks, replace a bank's plates |
| `canUploadDataFiles` | Upload data files; delete, download, append only files **they uploaded** |
| `canSort` | Run sorting (referral upload/paste, sort the check file) |
| `canRecord` (default on) | Recording sessions tab |
| `canCheck` (default on) | Live check tab and manual checks |
| sortable data files | Which data files the user may sort against (empty = all of the group's files) |

SuperAdmin always has record + check. The backend enforces everything (policies `ManageCheckFiles`,
`UploadDataFiles`, `Sort`, roles); the app hides or disables what the user cannot use and explains why
(e.g. "صلاحية الفرز غير مفعلة لحسابك (CanSort) — تواصل مع المشرف لتفعيلها").

**Subscription**: each user/admin has an expiry date or is unlimited.
- Expired: red banner "اشتراكك منتهي. تواصل مع الأدمن للتجديد." The user is **not** logged out.
- 4 days or less left: amber banner with the remaining time (days / hours / minutes, Arabic plural forms) and the date.
  The banner can be dismissed for the current app session.
- Unlimited: green badge "غير محدود (دائم)".
- The server sends push reminders at 4 days, 3 days, 2 days, 1 day and 2 hours before expiry.

**Disabled account / disabled group**: the server refuses; show "عذراً، هذا الحساب معطل حالياً من قِبل إدارة النظام…"
or "تم تعطيل المجموعة التابع لها حسابك…" and return to login.

**Data row limit**: a group or user may have a max number of data-file rows (or unlimited). Show usage
"استهلاك السعة: X / Y صف", warn when little is left, block uploads/appends when full.

## 3. Start, login, session

- **Splash**: logo + app name "رصد" (wordmark RASD) + tagline "تسجيل • تشييك • موقع • فرز". Restore the saved session, then go to
  the role's home (SuperAdmin → super-admin dashboard, Admin → admin dashboard, User → user shell) or to login.
- **Login**: email + password, plus a stable **device id** (16–128 chars, survives reinstall where the OS allows) and a
  readable device name. Validation: both fields required.
  - "Remember me" saves the **name and email only** (owner decision; no passwords on the phone). The last five accounts
    are offered above the fields; one tap fills the email, the ✕ removes it.
  - Wrong credentials, disabled account and "account bound to another device" each get their own message.
  - **Device bound to another phone**: show a help dialog explaining that the admin or super admin must reset the device,
    with a "copy message for the admin" button that copies a ready Arabic request including the email.
  - Success toast: "مرحباً بك يا {name} ({role})".
- Tokens: access + refresh (`POST /api/Auth/refresh`); refresh once on 401, with one refresh in flight at a time;
  if refresh fails → back to login with "انتهت صلاحية الجلسة، يرجى تسجيل الدخول مجدداً".
- **Logout** (confirmation dialog): remove the push token from the server, `POST /api/Auth/logout`, clear local data.
- **Change password** (a popup, from drawer/profile): current, new (8 to 128 characters, different from the current one),
  confirm (must match).
- My group: `GET /api/Auth/me/group`.

## 4. App shell and navigation

**User shell** (bottom tabs, a tab is hidden without its permission):
1. الفرز والإحالة (Sorting and referral) — section 8
2. التسجيل (Recording) — section 6, needs `canRecord`
3. التشييك (Live check) — section 5, needs `canCheck`
4. الخرائط (Maps) — section 9

The profile (section 12) opens from the side menu.

**Admin dashboard**: the same four work areas; the team area (section 11) opens from the side menu. **Super-admin
dashboard**: section 13 (record/check open from the side menu).

**Side drawer** (all roles): profile, change password, guidelines, settings, logout.
Admin adds: team members, member locations map, group matched plates, admin & group overview.
Super admin adds: recording, check, a notification to everyone.

**Global**:
- No-internet page with tips (Wi-Fi/data on, airplane mode off, coverage) and a retry button: after 3 seconds without
  a connection, never over a running recording or live check, and the user can go on without it (a thin banner stays).
  A toast when the connection returns.
- Shared Excel files opened from another app (e.g. WhatsApp "open with") go straight to the sorting page as a new
  referral file (toast "تم استيراد ملف الإحالة في صفحة الفرز: {name}").
- Files the user downloads can be **saved to the device** (user picks a place) or **shared** (system share sheet).

## 5. Live check (التشييك المباشر)

Purpose: the user drives and speaks plates; each plate comes back within seconds marked wanted or clean.

**Before starting**
- GPS must be on and permission granted; the start button stays locked ("تفعيل الـ GPS لبدء التشييك المباشر") until then.
  A banner with a "تشغيل" button, and the locked start button itself, turn it on or open the phone settings.
- Optional session info: recorder name (max 200 chars), district, street, Excel sheet name; kept on the phone.
- Show the active check file ("المرجع النشط: {file}"); if none, warn.
- Microphone permission; refuse to start during a phone call or while a field recording runs (and the other way round).

**Running** (SignalR hub `/hubs/live-check`, JWT):
- Client → server: `StartSession(recorderName, district, street, excelSheetName)`, `SendAudioChunk(bytes)`,
  `UpdateLocation(lat, lng)`, `StopSession()`.
- Server → client: `SessionStarted`, `PlateChecked`, `SessionStopped`, `AiDisconnected {message}`, `Error {message}`,
  `SessionNotActive {message}` (audio came for a session the server no longer has).
- Audio: PCM16, 16 kHz, mono, ~200 ms chunks, sent continuously while the session runs (screen locked too).
- If start takes longer than ~15 s: clear timeout message. If the server says a session is already active: "يرجى إيقاف أي
  جلسة نشطة سابقة من السجل، ثم إعادة المحاولة."
- Location sent regularly during the session.
- Keep the screen awake; on Android run a foreground service (mic + location) with the notification
  "CARFIND: تشييك لحظي نشط".
- Network quality pill: connection type (Wi-Fi / 4G-5G / offline) and ping to the server every ~5 s:
  < 100 ms excellent, < 250 ms OK, ≥ 250 ms weak (explain that plates may arrive late).
- Short network loss: buffer a little audio (bounded) and reconnect automatically; tell the user.
- `AiDisconnected` or `SessionNotActive`: open one new session by itself on a fresh connection, holding the audio meanwhile, and tell the user.
  If that fails, or the AI drops again before another plate: stop, keep what was received, say a new session can start.
- **Auto-stop after 10 minutes with no plate**, with a message.
- A session that ends by itself (idle, connection or AI lost) buzzes: 220, 220, 450 ms. Its message stays until dismissed.
- Stop button "إنهاء": wait for the last plates, then show the session as completed.
- Hint while listening: "انطق اللوحة كاملة بصوت واضح (قل «تعديل» للتصحيح)" — saying «تعديل» corrects the previous plate (handled by the server/AI).

**Each plate** (one table as in the first app: every plate on the server, 200 at a time, the running session's on top; a
row opens the plate's details; counters of all plates and wanted ones above it):
- Plate, status badge (مطلوبة green / سليمة grey on every screen, as in the first app; owner, 2026-12-22), observed vehicle type, vehicle type in the check file, bank name,
  district/street, recorder, time, GPS link, "مُعدّلة" if edited.
- **Wanted plate**: play `assets/audio/wanted-alert.m4a` ("إنتباه، سيارة مطلوبة") loudly even in silent mode, strong
  continuous vibration, and a popup with the plate's details over whatever is open; several wait in line, and one the
  driver corrects by voice leaves it. Clean manual entry: a message and one light vibration.
- Search box (plate letters/digits), copy plate, copy location link, open location in maps.
- Plates of the running session survive an app restart (kept on the device until synced with the server list).
- "مسح الكل" deletes every session and plate from the server after confirming, only when no session runs.
- Edit and delete a row (also while its session runs), convert to a data file.
- Export all plates as Excel (save or share).

**Manual check** (card on this page): plate input (see 16), optional vehicle type; needs GPS; result dialog:
wanted (bank, vehicle type in file, observed type, district, street, time) or clean.
`POST /api/check-sessions/manual-check`.

**History** (سجل الجلسات), two tabs:
- *Sessions*: list with search (name/recorder), status (مكتملة / قيد التسجيل / فشلت-منقطعة), totals (all / matched /
  unmatched); expand to see the session's plates (paged, searchable). Per session: download/share Excel, delete
  (not while recording), stop an active session. Multi-select → combined Excel (download/share). Delete all.
- *All plates*: every live-check plate, paged, search (plate/street/district/recorder), filter all / matched / clean,
  download/share Excel of all.
- Edit a plate row: plate, vehicle type, district, street, recorder name; scope "this plate only" or "whole session"
  (district + street + recorder applied to every plate of the session; plate and type only to this row).
  `PUT /api/check-sessions/plates/{id}`. Delete a row (confirm).
- **Convert to data file**: all live-check plates not yet converted → append to an existing data file or create a new
  one (default name "لوحات تشييك {date}"); report how many were added, or "no new plates".
- Endpoints: `GET /api/check-sessions`, `GET .../{id}/plates`, `GET .../plates`, `GET .../{id}/export`,
  `POST .../multi-export`, `GET .../export`, `POST .../convert-to-data-file`, `DELETE .../{id}`, `DELETE /api/check-sessions`.

## 6. Recording sessions (التسجيل)

Purpose: record a stretch of spoken plates, upload it, the server's AI extracts and checks the plates.

**Session info (required before recording)**: recorder name *, district *, current street * (with clear button);
optional Excel sheet name (it names the downloaded file). GPS on.

**GPS tracking mode**: Auto (point every N seconds, default 2) or Manual (a "pin" button during recording drops a point).
The two-second interval is not a choice on the page (the first app's client had it hidden). Show the number of captured points and a weak-signal warning (accuracy worse than ~25 m).
Points go to `POST /api/recording-sessions/{id}/gps-points` with their position in the audio (`audio_offset_ms`).

**Recording**
- Refuse to start during a phone call. Microphone permission.
- Audio: AAC (m4a), mono, 44.1 kHz, ~96 kbps.
- **Max 5 minutes**: gentle vibration + message at 4:00 ("تبقى دقيقة واحدة"), countdown pulses in the last 30 s,
  auto-stop at 5:00, then wait for the user: "تفريغ" (upload) or "حذف" (discard).
- **Incoming call → auto-pause**; resume only after the call; if resume fails, keep what was recorded.
- One round button records, pauses and resumes. Paused: "تفريغ" (kept on the phone first, then uploaded), "حذف"
  (asks first) or keep it for later. A wave moves with the voice; timer; foreground service notification "CARFIND: تسجيل ميداني نشط".
- After stopping, the recording is **kept on the phone** until uploaded. Upload ("تفريغ") runs in the background so the
  user can start a new recording right away.
- **Pending recordings** (saved but not uploaded, e.g. no network): banner "توجد ملفات معلّقة اضغط لتفريغ الكل (N)".
- Upload flow: create session `POST /api/recording-sessions` → GPS points → `POST .../{id}/complete` (audio file) →
  poll `GET .../{id}/status` (about every second) → toast "تم تفريغ التسجيل بنجاح واستخراج N لوحة" or failure with retry.
- If any plate in the result is wanted: popup "تم رصد لوحات مطابقة!" listing them (alert sound + vibration).
- Also allowed: finish a session by picking an existing audio file (m4a/mp3/wav).

**Manual plate insertion** (before or during a recording; the seventh box checks by itself): plate input + optional vehicle type, uses current GPS and the session info;
`POST /api/recording-sessions/manual-check`. A wanted result pauses the recording and alerts.

The recordings and the archive are the lower half of the recording page (2026-12-22, as in the first app); plates typed
in are listed in the archive only. Playing a recording waits until no recording or live check uses the microphone.

**Sessions list**: search; filter all / completed / pending / failed (with counts); each card: name, street, status
(تم / جارٍ التفريغ / فشل / قيد الانتظار), duration, GPS points, matched / unmatched counts.
Actions: details, view plates, re-transcribe (`POST .../{id}/retry`, also for failed), download/share Excel
(`GET .../{id}/export`), edit district/street (`PATCH .../{id}`; not while processing), append plates to a data file
(`POST .../{id}/append-to-data-file`, mode All / MatchedOnly / UnmatchedOnly), play/download/share audio
(`GET .../{id}/audio`), delete (not while processing). Multi-select: delete, share audio files; download all audio.
Delete all (`DELETE /api/recording-sessions`).

**Details**: type (voice / manual check), recorder, district, street, sheet, tracking mode, start/end, duration,
total plates, matched plates, GPS points, failure reason if failed.

**Session plates** (`GET .../{id}/plates`, `GET .../{id}/matched`): paged, search (plate/district/street), copy all,
per plate: bank, vehicle type in check file, district, street, recorder, time, copy plate, copy location link.

**Recording archive** (tab "تفريغ اللوحات المسجلة"): table of all transcribed plates: plate, type, recorder, district,
street, notes, location, date, match status. Search; edit a row (scope: this row, or district+street for the whole
session) `PATCH /api/recording-archive/{id}`; delete row; a plate is added with "إدراج لوحات" above it; clear all
(confirm); export/share Excel; convert to a data file (new or append, default name "أرشيف تسجيلات {date}").

## 7. (reserved — merged into 5 and 6)

## 8. Sorting and referral (الفرز والإحالة)

Two tabs: **Sorting** and **Referral history**.

**8.1 Data files (بيانات الفرز)**
- List: name, row count, uploader ("مرفوع بواسطتك"), status (processing / completed / failed), on/off switch for
  sorting, drag to reorder sort priority (`PATCH /api/data-files/reorder`).
- Badges: not allowed to sort against (admin restriction), read-only (someone else's file: may sort, not download/edit).
- Header: group name, total rows, capacity usage (section 2).
- Upload (`canUploadDataFiles`): Excel, optional password for encrypted files, progress + cancel, up to 200 MB;
  then watch `GET .../{id}/import-status` until completed ("تم اعتماد ملف البيانات بنجاح (N لوحة)").
  **Duplicate name** → offer "تغيير اسم الملف وإعادة الرفع" with a new name.
- Append rows to own file (`POST .../{id}/append`), download own file, delete own file (confirm).

**8.2 Check files (ملفات التشييك)** — inside a card on the live check page, and on a page of its own from sorting
- List with search, filter all / active / disabled; card: name, total plates, uploader, upload time.
- Set as active reference / deactivate (`PATCH .../{id}/toggle-active`). Warning when none is active. A running live check
  keeps the file it started with; that file cannot be deleted from this phone while the session runs.
- Upload (`canManageCheckFiles`): Excel or CSV, not empty, max 47 MB, progress + cancel. (The server's limit is
  50,000,000 bytes for the whole request, and 200,000,000 for data files: 190 MB here.)
- **Replace one bank's plates** in the active file: choose the bank (from `GET /api/check-files/banks`, with plate
  counts, type a name, or let the file's name say it; a name spelt another way means the same bank) + an Excel/CSV file → result: deleted, inserted, duplicates skipped, columns detected
  (plate, vehicle type, chassis).
- Download / share (`GET .../{id}/export`), delete (confirm).

**8.3 Start a sort**
- Filter type: **New** (recommended, excludes already sorted) or **Full**.
- Source A — **referral file** (Excel/CSV): pick or receive from another app → `POST /api/referral-jobs/upload/inspect`
  (with password if encrypted) → choose sheets (all / selected), the plate column per sheet (auto-detected first column
  by default), optional referral columns to include, and historical (data) columns to show → `POST .../upload`.
  The server keeps the inspected file for 30 minutes under `uploadId`: the start sends that instead of the file, and the
  file itself only when it is gone (410). The job gets the same id, so 409 "already consumed" is a job to follow.
- Source B — **paste plates**: one per line or comma separated, live count of detected plates + preview chips →
  `POST .../paste`.
- Source C — **sort the active check file**: `POST .../from-check-file`.
- Preconditions with clear messages: `canSort`, at least one data file, an active check file (for C).
- The sort types and sources are one page (2026-12-22, as in the first app): the filter type stays on top, then data
  files, data card (upload, password, data columns), check file, referral file, paste; a bar at the foot starts the sort
  (the file first, else the pasted plates) and copies, clears, downloads or shares the latest result.
- The data columns apply to the file and to pasted plates. The server reads an empty list as "all", so with none
  chosen the app asks for the car type alone.
- Then poll the job until done: "اكتملت معالجة مهمة الفرز بنجاح! تم العثور على X لوحة مطابقة من أصل Y".
- Latest job card on the sorting tab with quick actions (copy results, download/share report, clear).

**8.4 Referral job results**
- Job list (paged): status (processing / completed / failed), filter type, source (file / paste / check file;
  an old job sorted from a certificate batch keeps its plain label), created time, totals: plates, matched,
  unmatched, skipped. Stats strip: total jobs, processing, uploaded plates, matched (all but the first count the page
  shown; the server gives no totals).
- A job opens in place, in its history card and in the latest-result card, with no page of its own (2026-12-22, as in
  the first app).
- Results (`GET .../{id}/results`): one interactive spreadsheet per data file (zoomable, columns can be hidden/shown);
  duplicates coloured; columns = plate + chosen historical columns (vehicle type, district, street, GPS, time, notes,
  recorder) + chosen referral columns. Search. Copy all / one record / one plate, open location.
- "مستبعدة" is `skippedPlatesCount` (the server's WhatsApp text calls it "فرز من الإحالة"). The job's own matched count
  does not change when a row is removed, so an open result counts its rows.
- Unmatched tab (`GET .../{id}/unmatched`, paged), search, copy.
- Per matched row: edit the historical record (plate, vehicle, location link or coordinates, date, recorder, note;
  `PATCH /api/HistoricalPlates/{id}`, syncs other results), remove from this result only, or delete from the data file
  permanently (`DELETE .../{id}/results/{matchResultId}`).
- Append all plates of the job to the active check file under a bank name (suggested banks list), reporting appended
  and skipped-already-present counts (`POST .../{id}/append-All-to-check-file`).
- WhatsApp share (`GET .../{id}/share/whatsapp`).
- Export full report / matched only / unmatched only (download or share); multi-select jobs → combined Excel
  (`POST .../export-combined`).
- Delete a job, delete all jobs (confirm).

## 9. Maps (الخرائط)

- Two sources: **Latest** (latest sort results, `GET /api/maps/latest`), with a "سياراتي فقط" switch for the cars
  recorded by me, and **Uploaded file** (`GET /api/maps/uploaded-file`). The map fills the page, a panel at its foot.
- Upload / replace / delete a map file (Excel, choose sheet; admins and users without a group only):
  `POST` / `DELETE /api/maps/uploaded-file`.
- Map with car markers (clusters when several cars share a spot), my location marker, zoom, fit all. OpenStreetMap
  tiles drawn by MapLibre (no key), with the "© OpenStreetMap" credit on the map.
- Car card: plate (copy), make, model, colour, year, vehicle type, district, street, recorder, recorded time, notes,
  source; copy coordinates; open the way in Google Maps. It opens over the map; cars sharing a spot are in one card.
- A dismissible notice counts the cars without coordinates and opens their list.
- Results list: search (plate/street/district), tabs "on the map" / "without coordinates"; **sort by nearest by road**:
  driving distance and time from my location (routing service for the nearest 200 places; straight-line estimate for
  the rest, and for all that remain once a request fails);
  show "2.3 كم • 5 د".
- Location permission / GPS-off dialogs with buttons to open settings.

## 10. Lease certificates: not in the mobile app

The owner cut certificates from the mobile app (2026-12-21): no pages, menu items, batch sorting or PDF viewer. The
backend's certificate routes stay for other clients; the app calls none of them.

## 11. Admin: team (المشرف)

- **Members** (`GET /api/admin/users`, search, paged): name, email, active, joined date, permission chips.
  Member detail; edit name + email (valid email); remove from group (confirm); **reset device** (confirm, explains the
  user binds the new phone on next login).
- **Member permissions** (3 switches: manage check files, upload data files, sort) `PUT /api/admin/users/{id}/permissions`.
- **Data files the member may sort against** (search, select all/none) `GET/PUT /api/admin/users/{id}/data-file-permissions`;
  note when the member's sort permission is off.
- **Matched plates** for the group (`GET /api/admin/matched-plates`) or one member
  (`GET /api/admin/users/{id}/matched-plates`): source (live check / recording archive) with counts, search
  (plate, member, recorder), table or cards + details (raw plate, recorder, type, district/street, time, notes, map
  link), copy. The server filters by neither source nor vehicle: the source counts and filter cover the page shown.
- **Member locations** (one-shot snapshot, no continuous tracking): button "طلب المواقع" → `POST /api/member-locations/request`
  (cooldown between requests, show seconds left) → members' phones answer over hub `/hubs/member-location`.
  Map (the whole page) with available members by name, a panel with the counts that opens into the list, the
  unavailable ones last ("الجهاز مقفل أو خدمة الموقع غير مفعلة"), focus member,
  fit all, copy coordinates, open in Google Maps, snapshot time.
- **Every logged-in phone** keeps `/hubs/member-location` connected quietly: on `LocationRequested(requestId)` it takes
  one GPS reading and calls `ReportLocation(requestId, lat, lng)`, or `ReportUnavailable(requestId)` if it can't.
- Admin & group overview page: admin info, group, member count, scope of admin powers.

## 12. Profile, settings, guidelines

- **Profile**: name, email, role, group; subscription card (status, expiry, remaining time); permissions card (each of
  the 5 permissions on/off with a one-line explanation); my wanted-plate matches of the current session (the last 5,
  never those of another account used on the same phone); change password; logout.
- **Settings** (a sheet over the current page): theme dark/light, or as the phone; alert sound test ("تجربة"); vibration test; push notifications on/off (off removes
  the token from the server, on registers it; respects a previous "off" on app start); GPS status + open phone settings;
  app info (user, role, subscription, app version, server status); open guidelines.
- **Guidelines** (in-app help made for the role: a user reads the field topics, an admin the admin and field ones, a
  super admin all; searchable, filter by section or category, expand/collapse all; each item has steps, optional tip
  and warning). Topics to write (fresh wording):
  - Field user: voice recording; live check; wanted alerts (sound even in silent mode, vibration; test in settings);
    battery settings so the OS doesn't stop the app (Unrestricted battery, Autostart on Xiaomi/Huawei/Oppo); subscription
    and renewal; working with weak internet.
  - Admin: managing members; member locations map; data-file permissions; group matched plates and export; resetting a
    member's device.
  - Super admin: users and admins; subscriptions (quick months / exact date / unlimited); groups; data and check files;
    push notifications.
  - Footer: "contact your group admin or the system admin" for help.

## 13. Super admin (لوحة التحكم المركزية)

Tabs: Groups, Admins, Users, System & account.

- **Overview**: counts of groups, admins and users with how many are active; what needs a look (groups without admin,
  users without group, expired subscriptions, disabled accounts); whether the server answers; a notification to
  everyone (section 14); refresh; logout.
- **Admins** (`/api/super-admin/admins`): search, list (group managed, record/check chips, subscription), create (name,
  email valid, password min 8), edit (name, email, optional new password), activate/deactivate (confirm; cannot
  deactivate yourself), reset device, subscription, features (record / check switches).
  Files and usage. Only for an admin who leads no group: back to a plain user with chosen permissions (`POST
  .../{id}/demote-to-user`), and delete (`DELETE /api/super-admin/users/{id}`, which also removes their own files,
  recordings and checks).
- **Users** (`/api/super-admin/users`): search (name, email, group), filters all / active / disabled / without group /
  expired subscription + by group; KPIs. Create (name, email, password, optional group, permissions: manage
  check files, upload data files, sort). Edit (name, email, optional new password). Activate/deactivate (confirm).
  Reset device. Subscription. Features (record / check). Permissions + sortable data files. Assign to group / move /
  remove from group. Data row limit (number ≥ 0 or unlimited; "set at group level" note). Delete (confirm; the server
  moves the user's data and check files to the group admin and reports how many). Leaving a group hands the files to
  its admin too; a disabled group takes nobody. Only for a user in no group: become an admin (`POST
  .../{id}/promote-to-admin`; they sign in again).
- **Groups** (`/api/super-admin/groups`): search (name/admin), filters all / active / disabled / without admin; KPIs.
  Create (name, admin: required by the server), edit (name), activate/deactivate (confirm; disabling blocks members),
  data row limit, delete (only when empty). An admin leads one group. To change who leads: hand it to an active member
  (`PUT .../{id}/transfer-admin`: they become the admin and own its files, the admin before becomes a member with chosen
  permissions, both sign in again), or assign another admin who leads none. Group page: members with search, add a
  registered or a new researcher, remove, supervisor card.
- **Files and usage** of a group (`GET .../groups/{id}/files`) or of an account outside any group (`GET
  .../users/{id}/files`): rows used against the limit, data and check files with download and share
  (`/api/super-admin/data-files|check-files/{id}/download`).
- **Subscription sheet** (users and admins): current status; three modes: quick months (+1, +2, +3, +6, +12;
  extends from the current expiry if still valid, else from now; live preview of the new date), exact date + time
  (must be in the future), unlimited. `PUT .../{id}/subscription`.
- Pickers search the lists already loaded, as they need more than a name (disabled, already leading a group).

## 14. Push notifications

- Register the FCM token after login (`POST /api/Notifications/device-token`), remove on logout or when switched off
  (`POST .../device-token/remove`). Android 13+ asks for notification permission. Failures never block the user.
- Known pushes: subscription reminders, broadcast messages from the super admin. The backend also sends "new
  certificates" alerts; they show like any other push, with nothing to open in the app.
- The super admin's broadcast (`POST /api/Notifications/broadcast`): message up to 1000 characters, optional title up to
  200 (the server puts "CarFind" without one); looked at once more before it goes. The server queues it (202) for every
  phone with a token and never retries, so after a timeout the app warns before sending again.
- In foreground: show an in-app toast; in background: system notification (channel "تنبيهات CARFIND").

## 15. Errors and messages

Map server responses to Arabic: no internet; timeout (long uploads say so); 401 → session expired; 403 → no permission;
404 → item not found; 409 → already exists (e.g. duplicate file name, duplicate email); 400 → invalid data (show the
server's message when it gives one); 5xx → temporary server error; wrong file password; device bound to another phone;
account/group disabled. Success messages are short toasts.

## 16. Shared pieces

- **Plate input**: boxes (3 letters + 4 digits, the keyboard changes by itself); a whole plate pasted or spoken into
  them ("أ ب ج 1234" or "1234 أ ب ج") fills all. Arabic-Indic
  digits converted to 0–9. Normalise: unify أ/إ/آ→ا, ة→ه, ى→ي; spoken words for letters/digits (e.g. "ألف باء جيم
  واحد اثنين ثلاثة أربعة" → "ا ب ج 1234"); letters before digits; compact form for the API.
- **Excel export**: every export can be saved to a chosen place or shared; sensible Arabic file names with the date.
- **Location guard**: a fresh, accurate GPS fix (never 0,0) is required for checks and recordings; dialogs for GPS off /
  permission denied / permanently denied (open settings). Show progress while getting the fix.
- **Strong alerts**: wanted-plate sound plays even in silent mode; vibration patterns: strong (match), light (clean),
  gentle (4:00 warning), countdown pulses (last 30 s).
- Pagination bar, pull-to-refresh, empty states with a hint, loading states, search boxes.

## 17. Not carried over (old app had it, backend doesn't support it)

- Live-check warnings `LatencyWarning`, `NetworkLagDetected`, `ConnectionQualityWarning`, `WeakConnection` (never sent).
- `AccountDeactivated` hub event (disabled on the server).
- Delete admin; referral "append unmatched to check file"; paged referral "matched" list (no routes).
- Offline wanted-vehicle cache / on-phone voice scanner (fake demo data).
- Saved passwords, Shorebird patches, Firebase Remote Config update dialog.
- Sentry: decide crash reporting separately (not part of this contract).

## 18. Open items (ask before building those parts)

- App name, package id / bundle id, icon for the new app.
- Production API base URL (and HTTPS domain) for the new app.
- Whether a "please update" prompt is wanted on top of store updates.
- Crash reporting tool.
