# AGENTS.md — دفتر المحفظة (Daftar)

Instructions for any coding agent (Claude Code, Codex, Cursor, …) working in this repo.

> **Work follows [`docs/ROADMAP.md`](docs/ROADMAP.md)** — one phase per session, in order, stopping at every ⛔.
> Talk to the project owner in **Egyptian Arabic**. Code, identifiers and commit messages stay in English.

## What this app is

A ledger for a small mobile-wallet service point in Egypt (نقطة خدمات محافظ إلكترونية).
The shop owner records every customer operation and the app tracks wallet balances,
wallet limits, profit, and the cash drawer.

- **Services:** Vodafone Cash wallets (`vf`) and InstaPay (`insta`).
- **Operation kinds** (`data-k`): `out` تحويل, `in` سحب, `iout`/`iin` (InstaPay), `topup`, `cashout`, `itopup`, `icashout`.
- **Money model:** customer commission (`f`) is profit; wallet fees charged to the owner (`c`) reduce profit.
  Wallets have daily and monthly limits that reset at midnight / first of month, **Cairo time**.
- **Tabs:** عملية (new operation) · المحافظ (wallets, with balance totals) · اليوم (today: profit tiles, wallet balances, cash count & daily close) · الآجل (customer deferred-cash accounts) · السجل (history). إعدادات (settings, backup, wipe, account) opens from the gear icon in each page header on phones, and stays in the nav on wider screens.
- **Limits:** a wallet may carry `pre: {mk, i, o}` (usage this month before the app was used, entered as "remaining" in the wallet sheet); it counts only while `mk` is the current month.
- **Wallet cards:** today's send/receive room is capped by what is left of the month (`walletRoom` in `domain/limits.js`, display only); the reason shows on its own line (`.limnote`). A wallet can be deleted from its sheet only if no operation ever used it (`walletInUse`); otherwise deactivate it.
- **Payments/airtime from a wallet (دفع / شحن):** a normal `out` record flagged `pay:1` (fee 0, wallet cost 0 by default; wallet down, cash up, no profit, counts as sent). Made from the small kind button on عملية, or from Vodafone Cash SMS (`تم دفع مبلغ…`, `تم شحن رصيد… وخصم…` → pending item `k:'pay'`, amount = what the wallet really lost; airtime SMS have no operation number so the id is a hash of date+text). Old app versions compute these records correctly; only the pending-card label needs the new version.
- **Phones on the account:** each signed-in phone writes `settings/dev_<id>` (`application/devices.js`); listed in إعدادات → المزامنة والموبايلات. Not part of backups.
- **Per-phone permissions:** the owner sets, per other phone, which features it may use (`domain/perms.js`: profit, settings, void, wallets, close, credit) from إعدادات → الموبايلات; stored as `perm:{flag:false}` on `settings/dev_<id>` (missing = allowed). Applied by `applyPerms()` in `main.js` (`np-<perm>` classes on `<html>` hide `[data-perm]` elements) and re-checked in the click handler. Organizational only, not security (same account on every phone; a reinstall gets a fresh full-permission device id). Cloud mode only.
- **Automatic daily backup:** `application/autoBackup.js` — first phone that opens the app each day with fresh server data writes `backups/bk_<day>_<i>` chunks + `backups/index` (last 7 days, plus a `pre` copy saved before any restore). Listed/restored from إعدادات. Needs the Firestore rules to allow the `backups` collection. Phone docs (`dev_*`) are excluded.
- **Pending SMS cleanup:** the عملية card lists pending messages newest-first with day separators (النهارده / إمبارح / date), shows the first 5 and a «عرض الباقي» toggle (`ui.pendAll`). «تجاهل القديم…» opens a sheet (older than 7 days / before today / all, with counts and date range; «all» needs a second tap) and `ignorePendingMany` writes one `ign` update; the toast has «تراجع» (`unignorePending` removes only the ids just added). Ignoring only hides — it records nothing and never changes balances.
- **Look & feel (UX batch 2):** calm blue palette (`--accent:#2463c9` light, `#6ea8ff` dark; green stays for money in, orange for money out, red for errors), `--out`/`--out-soft` token for money leaving a wallet (orange, not red — red stays for errors). Pending cards show the amount big with a sign and a coloured edge (`.sp.up` green = wallet up, `.sp.dn` orange = wallet down); the fee field has a visible label; the missing-opening-cash banner is a calm `.notice.info`.
- **Settings sections:** إعدادات is grouped into collapsible `.sgroup` details (الأسعار والمظهر open by default · الرسائل والخلفية · الحساب والموبايلات · النسخ الاحتياطي), danger zone last. All element ids are unchanged. The عملية tab's «ابدأ في 3 خطوات» guide (`renderGuide`) has tappable steps (wallet numbers → المحافظ, balances → اليوم, opening cash → sheet).
- **Balance drift:** `domain/drift.js` compares the SMS balance of the latest SMS-confirmed operation (+ later operations) with the app balance; shown as a soft line on the wallet card and on pending cards. Display only.
- **Customer rename (الآجل):** records keep the name they were written with; a rename adds `settings.ca[oldKey] = newName` (alias map, followed by `resolveCust` in `domain/customers.js`; `compute` uses it for ledger records and `settings.cb`). `settings.cm[key]` also holds `{n, lim, ph, note}`. Search in الآجل covers name, phone, note and the notes of that customer's deferred operations. Old app versions ignore `ca` and show the old name as a separate account.
- **Wallet list order & alerts:** المحافظ sorts by balance (biggest first, stopped wallets last) or the saved order (`ui.wsort`, per phone in `localStorage` `dw_wsort`; `sortWallets`, display only). `domain/alerts.js` warns when a send/receive limit has ≤20% left or a wallet is under its own `minBal` (field in the wallet sheet); banner on المحافظ and اليوم.
- **Reports & history search:** السجل has a العمليات | تقارير switch (`domain/reports.js`: Saturday–Friday weeks or calendar months, per-wallet and per-day tables using `daySum`). The history search box looks through all live operations. `editTxNote` edits only the note of an operation (all legs of a split) and flags it `ed:1` ("معدّلة"); amounts/wallets/customers are never edited — void and re-enter instead. Needs the `void` permission.
- **Background service & phone notifications (APK only):** `android-native/` (copied into the Capacitor project by `build-apk.yml`) holds `KeepAliveService` (foreground service — default ON since the SMS upload needs it on Oppo/Realme/Infinix, off only if `dw_ka`==="0" (switch in إعدادات → الخلفية) — quiet permanent notification, restarted after boot by `BootReceiver`) and the `Daftar` plugin (`status`, `setKeepAlive`, `requestNotifPermission`, `requestBatteryExemption`, `notify`); JS side `infrastructure/nativeBridge.js` (null on the web). `domain/limitNotify.js` decides when a limit has ≤20% left or is used up (text shows the amount left, the limit and the %), once per wallet+limit per day/month; `main.js` remembers sent keys in `localStorage` `dw_lnsent` and the first run only records the current state (no burst). Per-phone switches in إعدادات → الخلفية والإشعارات (`dw_ka`, `dw_ln`). The Java is not compiled by the unit tests — CI's APK build is the check.
- **Automatic SMS upload without opening the app (APK only):** `SmsReceiver` (SMS_RECEIVED, sender contains VF) first saves the message in `SmsOutbox` (SQLite `daftar_outbox.db`, durable, before any network), schedules the persisted `UploadJobService` job (JobScheduler, needs network, backoff; also an hourly periodic job and one after boot), and for a message that has an operation number uploads it at once inside `goAsync()` (short timeouts; on failure an expedited job on Android 11+ and the persisted job do it). Messages containing `شحن` (airtime: no operation number, so `parseSms` makes the id from date+text) are never uploaded from the receiver; they stay in the outbox as `FROM_INBOX` until their row appears in the SMS inbox, and that row (with the inbox date) is uploaded, so ids are unchanged. `SmsUploader` (one run at a time, `LOCK`) reads `content://sms/inbox` (last 14 days, ≤200) and writes `users/<uid>/settings/rawsms_<deviceId>` = `{ts, items:{key:{a,b,d}}}` (keys `m<_id>` from the inbox, `o<hash>` from the outbox) through the Firestore REST `documents:commit`, signed in with the Firebase refresh token the web side hands over via `setSyncAuth` (`handOverAuth` in `main.js`, on every sign-in/app start; `clearSyncAuth` on sign-out). Outbox entries are marked sent only after HTTP 200, so a killed process or a lost connection re-sends them (same keys overwrite themselves); unsent entries are kept 30 days and are tagged with the account uid. The Java never builds an id: JS `rawInbox` (`application/smsImport.js`) parses those docs with `parseSms` into inbox entries keyed `~raw~<dev>`, so pending items/drift work unchanged, ids match a normal scan and the same message under two keys is one item. `wipe.js` deletes `rawsms_` docs for those keys; backups/restore exclude `settings/rawsms_*`. Status line `#smsUp` in إعدادات → الخلفية (last upload, queued/waiting counts, last receive, missing permission, expired login) plus a battery/brand tip (`domain/bgHints.js`; Oppo/Realme/Infinix/Samsung stop background apps on their own). Each phone must open the app once (login hand-over + RECEIVE_SMS permission). The Java is only verified by CI's APK build and real phones; `tests/unit/outbox-rules.test.mjs` pins the id rules it depends on.
- **Sync:** Firebase Auth + Firestore (collections `ledger`, `wallets`, `settings`, `closes`), offline-first with a local DB fallback. Several phones can share one ledger.
- **Android:** `.github/workflows/build-apk.yml` wraps the web app with Capacitor 6 and adds a native `SmsReader` plugin that reads Vodafone Cash SMS (`parseSms`, `scanSms`).

## Repo layout

Clean architecture, native ES modules, **still no build step**. `index.html` is a thin shell: markup,
`<link>`s to `styles/*.css`, and one `<script type="module" src="src/main.js">`. The full layer-by-layer
map (every function, every piece of state, where it lives and why) is `docs/ARCHITECTURE.md`; the
pre-refactor snapshot of the old single-file app is `docs/inventory.md`.

| Path | Role |
|---|---|
| `index.html` | Thin shell: markup + stylesheet links + the one module script tag |
| `styles/` | `tokens.css` (design tokens, light/dark), `base.css`, `layout.css`, `components.css` — exactly the old `<style>` block's rules, split, not redesigned |
| `src/domain/` | Pure logic: money/fees, limits, Cairo time/day-keys, split planning, wallet ranking, SMS parsing, number normalization. Imports nothing outside `domain/` |
| `src/application/` | Use cases (record/void a tx, close day, manage wallets/settings, wipe, backup, SMS import, auth, sync) + JSDoc ports (`DbPort`, `AuthPort`, `SmsPort`, `ClockPort`) in `ports.js`. Never imports `infrastructure` |
| `src/infrastructure/` | Adapters implementing those ports: Firestore, the local-DB fallback, Firebase Auth, the SMS plugin bridge, `localStorage`, file download/read, service worker registration, the install prompt |
| `src/presentation/` | The store (reactive state, replaces the old `S`/`UI`/`changed()`), router, `dom.js`/`formatters.js`, `views/` (one per tab), `components/` (sheet, toast, pill, bars, txRow, pendingCard) |
| `src/main.js` | Composition root: picks the local or Firestore adapter, wires every use case to it, mounts the views, owns the delegated click handler and the boot sequence. The only module allowed to import from every layer |
| `tests/` | `node --test` suite: `unit/` (domain + application, real code against fake adapters), `helpers/fakeAdapters.mjs` |
| `scripts/check-precache.mjs` | Fails if any file under `src/`/`styles/` is missing from `sw.js`'s `FILES` |
| `sw.js` | Service worker. Caches app files + Firebase SDK for offline |
| `manifest.webmanifest` | PWA manifest (`lang: ar`, `dir: rtl`, theme `#0d6b54`) |
| `firebase-config.js` | Public Firebase web config (not a secret; security is in Firestore rules) |
| `assets/icon-*.png` | App icons |
| `.github/workflows/build-apk.yml` | Debug APK build — manual (`workflow_dispatch`), and automatic on push/PR into `main` |
| `.github/workflows/ci.yml` | `node --test` + `node scripts/check-precache.mjs` on every PR and on push to `saeed-develop`/`main` |
| `README.md` | Minimal GitHub landing page |

### Where to find a built APK

`build-apk.yml` publishes to GitHub Releases (not just the zipped workflow artifact, which needs an
extra unzip step):

- **Push to `main`** → a new release tagged `v1.<run number>`, APK attached as `daftar-v1.<N>.apk`,
  with auto-generated release notes. Only the latest 5 `v1.*` releases are kept; older ones are deleted
  automatically.
- **Any PR into `main`, or a manual `workflow_dispatch` run** → the single rolling pre-release tagged
  `preview` gets its `daftar-preview.apk` asset replaced. The release page URL and the asset's direct
  download URL never change, so that link always serves the latest test build.
- The zipped `daftar-apk` workflow artifact (Actions tab) is also still produced on every run, as a
  harmless backup — prefer the release download link day to day.

There is **no build step, no bundler, no package.json**. Firebase compat SDK 10.12.2 loads from gstatic.
Every `.js` file: plain JS, `// @ts-check` + JSDoc (no TypeScript compiler runs — it's for editor
hints and documentation).

## Hard rules

1. **Bump the cache on every shipped change.** Any change to a cached file → increment `CACHE` in `sw.js` (`daftar-vN` → `daftar-vN+1`), or installed phones keep the old version.
2. **New files must be registered in two places:** the `FILES` array in `sw.js` and the `cp -r` lines in `build-apk.yml` (which copy all of `src/`/`styles/` — a new file inside an existing folder needs no workflow change, but a new top-level file does). Run `node scripts/check-precache.mjs` — it fails if anything under `src/`/`styles/` is missing from `sw.js`.
3. **Don't change stored data shapes casually.** Ledger records, wallets, settings and closes are synced between devices and exist in users' backups. If a field must change, read the old shape too (backward compatible) — never break `restoreData` on old backup files.
4. **Never break offline.** No runtime dependency on a CDN except the already-cached Firebase SDK. Fonts, icons, and images must be local files (and added per rule 2). Inline SVG is preferred for icons.
5. **RTL first.** `<html lang="ar" dir="rtl">`. Use logical CSS properties (`margin-inline-start`, `padding-inline`, `inset-inline-end`, `text-align:start`). Never hard-code `left`/`right` for layout.
6. **Numbers:** displayed with Western digits via `fmt` / `fm2` (`en-US`), with `font-variant-numeric: tabular-nums`. Input accepts Arabic-Indic digits via `NUM()` / `nrm()` — keep that. Phone numbers are `dir="ltr"` + `unicode-bidi:isolate` (`.ph`).
7. **Copy is Egyptian Arabic**, short and practical, matching the existing voice ("الزبون بيدّيني كاش وأنا أحوّل"). Don't switch to formal MSA or English in the UI.
8. **Money logic is load-bearing.** `compute`, `buildPlan`, `rank`, `walletCost`, `xferCost`, `maxAmt`, `cd`, `wd` decide balances and profit. UI work must not change their behavior; if a change is required, state it explicitly and verify the totals before and after with the same inputs.
9. **Destructive actions** (void a tx, wipe transactions, wipe all, restore backup) keep their confirmation step and the `--bad` styling.
10. **Respect the layer boundaries** (see `docs/ARCHITECTURE.md` §1): `domain` imports nothing; `application` imports `domain` and its own `ports.js` shapes, never `infrastructure`; `infrastructure` implements those ports; `presentation` calls `application` use cases and never constructs a `db.collection(...)` call itself. Only `src/main.js` (the composition root) imports from every layer. New code goes in the layer it belongs to — new money/time/kind logic in `domain/`, a new user action in `application/` (+ an adapter in `infrastructure/` if it needs one), new markup/rendering in `presentation/`. **Always `esc()` user text** (from `presentation/formatters.js`) before putting it in `innerHTML`.

## UI work

For any change to layout, styling, navigation, theming, or components, **load the `daftar-ui` skill first** (`.claude/skills/daftar-ui/`). It is the design system for this app: tokens, light/dark/system theme, responsive shell (bottom nav → rail → sidebar), and component recipes.
After a UI change, run the `daftar-ui-review` skill to check it across themes and screen sizes.
For a bigger visual direction (redesign, new screen), `frontend-design` helps pick a deliberate look — but `daftar-ui` rules win where they conflict.

## Run locally

```bash
python3 -m http.server 8080   # then open http://localhost:8080
node --test                   # the domain + application test suite
node scripts/check-precache.mjs
```

- Service workers need `localhost` or https. When testing CSS/JS changes, use DevTools → Application → "Update on reload", or bump `CACHE`.
- Without Firebase reachable, the app falls back to the local DB.
- Check the browser console: it should be free of errors on every tab.
- `node --test tests/` fails on at least one Node install (`MODULE_NOT_FOUND` on the bare directory path,
  reproducible even outside this repo); bare `node --test` uses the same default discovery and works.

## Git

- Branches: `main` = what users get (live app + APK). `saeed-develop` = integration. Every phase works on its own branch from the latest `saeed-develop`, named in the roadmap.
- **You own the GitHub flow** (with the `gh` CLI, authenticated as the owner). After each phase (or a meaningful chunk):
  1. `git push -u origin <branch>`
  2. Open (or update) a PR into `saeed-develop` with `gh pr create --base saeed-develop` — English title; body = what changed, how it was verified, roadmap phase.
  3. Wait for checks: `gh pr checks --watch`. Fix anything red on the same branch.
  4. When green: `gh pr merge --merge --delete-branch`, then `git checkout saeed-develop && git pull`.
- **`main` is never pushed to directly.** At a ⛔ stop, or when the owner asks, open a release PR `saeed-develop → main` and give the owner its link. **Merge it only after the owner explicitly says so in chat** (e.g. "انشر" / "merge to main"), because merging `main` ships to users.
- Keep `saeed-develop` up to date with `main`: if `main` has commits that `saeed-develop` lacks, merge `origin/main` into `saeed-develop` (via a small PR) before starting a phase.
- Never force-push, never rewrite pushed history, never delete `main` or `saeed-develop`, never touch other people's branches or PRs unless the owner asks.
- If `gh` is missing or not logged in, stop and tell the owner (in Egyptian Arabic) to run `gh auth login` — don't work around it.
- Small, focused commits; message says what changed for the user (e.g. "ui: sidebar navigation on wide screens").
