# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Migration in progress (branch `migration/sveltekit`)

The repo is being rebuilt as one SvelteKit app replacing this SPA and the .NET back end (`D:\aa-dev\AppDev\CurationBack`, readable from the shell). Plan and phases: [docs/migration-plan.md](docs/migration-plan.md). This section will replace the rest of the file in Phase 8.

**Layout:** the new app is at the repo root (`src/`, `static/`, `e2e/`, `vite.config.ts`, `Dockerfile`, `fly.toml`). The old SPA was moved unchanged to [legacy/](legacy/) as the porting reference; everything below "Legacy SPA" describes it, with paths relative to `legacy/`. `data/` (gitignored) is the local copy of the Fly volume: `curation.db`, `traffic.db`, `pics/`.

**Commands (new app):**
- `npm run dev` — dev server on port 5050
- `npm run build` / `npm run preview` / `npm start` (runs `build/` with Node)
- `npm run check` — `svelte-kit sync` + `svelte-check`
- `npm run test` / `npm run test:run` — Vitest unit tests (`src/**/*.test.ts`)
- `npm run test:e2e` / `npm run test:e2e:headed` — Playwright tests in `e2e/`; builds and serves on port 4173 itself; uses installed Chrome (`channel: 'chrome'`), no browser download

**SvelteKit 3 specifics:**
- No `svelte.config.js`: kit options (adapter etc.) go in `sveltekit({...})` in `vite.config.ts`.
- `#lib/...` (package.json `imports`) replaces `$lib`; import TS files **with** the extension: `import { x } from '#lib/nav.ts'`.
- Env vars are declared in `src/env.ts` with `defineEnvVars` and imported from `$app/env/private` / `$app/env/public` (no `$env/*` modules). `$app/env` gives `browser`/`dev`/`building`.

- Hook types (`Handle` etc.) come from `@sveltejs/kit/hooks`, not `@sveltejs/kit`.
- `goto()` to a URL with no matching route throws `navigation_route_missing` (no full-page fallback).
- The CSRF origin check also covers body-less POSTs, so a server run outside Fly needs `ORIGIN` set (e2e does this) or every `fetch(..., { method: 'POST' })` without a JSON body gets 403.
- The build validates `src/env.ts`: required non-static vars need a value at build time (the Dockerfile passes a placeholder `SESSION_SECRET`; non-static values are read at startup, never inlined).

**Data:** `#lib/server/db/` — `better-sqlite3` + Drizzle over the existing `curation.db` tables (PascalCase columns, no Drizzle migrations; `schema.sql` is the matching DDL for empty/test DBs). `getDb()` opens `DATA_DIR/curation.db` lazily and sets WAL. Dev: `.env` holds `SESSION_SECRET` (see `.env.example`).

**Auth:** `#lib/server/auth/`.
- Passwords: `password.ts` is compatible with BCrypt.Net-Next `EnhancedHashPassword` (SHA-384 → base64 → bcrypt, cost 13), so existing hashes verify and new ones work in the old back end too. Vectors from the real .NET library are in `password.test.ts`.
- Session: httpOnly SameSite=Lax cookie `session` = `<userId>.<expiresAt>.<HMAC>` (10 days). The HMAC covers the user's current `PwHash`, so a password change ends other sessions. No session table; `hooks.server.ts` re-reads the user each request (disabled/deleted/demoted take effect at once) and sets `locals.user` (`App.SessionUser`, never the hash). Root layout passes it as `page.data.user`.
- Login: `POST /api/auth/login` `{ email, pw }` (emails case-insensitive; disabled, deleted and password-less users refused with the same message; 10 failures per email per 15 min → 429). `POST /api/auth/logout`. UI: `SignIn.svelte` modal from the footer; sign-out does a full page load to `/curation`.
- **Admin-only = put it in `src/routes/(admin)/`.** `hooks.server.ts` guards the whole group (pages redirect Home, `/api/...` gets 403), covering pages, actions and `+server` endpoints. Signed-in-only endpoints outside the group check `locals.user` themselves (see `api/test/secured`).

**Pictures (shared, `#lib/pictures.ts`, `#lib/keywords.ts`):** `PublicPicture` type, `getSlug` (file name minus extension; **always match slugs exactly**), image URLs (`picUrl`, `thumbUrl`, `thumbSrcset`), `orderBySeq`/`orderByTs` (return new arrays), keyword matching (`getKeywordsAll` = keywords + file-name parts + title words, lowercase; `filterByKeyword`, `getSuggestions`, `getKeywordsSummary`). Server queries: `#lib/server/pictures.ts` (public = not deleted and not missing, in seq order).

**Images:** `/pics/<file>` serves any file in `DATA_DIR/pics` (`pic-files.ts`: name validation, ETag/304, 1 h cache — files can be replaced under the same name). `/thumbs/<480|1200>/<file>.webp` (`thumbs.ts`) makes WebP thumbnails with sharp on first request into `DATA_DIR/thumbs/`, remade when the original is newer; `deleteThumbs(fileName)` after a rename/replace/delete.

**RSS:** `GET /api/pictures/Rss` (`rss.ts`), the old URL; `src/hooks.ts` `reroute` accepts any letter case for the kept old URLs in `#lib/legacy-paths.ts` (ASP.NET routes ignored case). Item link/guid must stay `<origin>/curation?p=<slug>` or feed readers re-show old items.

**Curation page:** state (`kw`, `p`, `newest`) is read from the URL once and written back with `goto(url, { shallow: true, replace: true })`; the server load doesn't read the query, so these never reload data. **Gotcha:** after Back, `page.url` is the URL the history entry was first loaded with, not the shallow-updated one — read `location` in the browser (see the `initial` block). Newest-first is a `newestFirst` cookie (so SSR renders it), carried over once from the old SPA's `localStorage.userSettings`. The carousel's index is bindable (page owns it); it captures the pointer only after a 10 px swipe so clicks reach the slide. `/curation?p=` and `/picture?p=` render Open Graph tags server-side.

**Admin (Phase 4):** pages `(admin)/admin-pics` (`?pid=` scrolls to a row), `(admin)/curation2`, `(admin)/admin` (`?tab=users|dbs|keywords`); components in `#lib/components/admin/`. Admins also get an "Edit" link in the Curation info bar (`EditPicModal`, loads the admin record when mounted; a soft-deleted picture stays on screen until reload, a destroyed one is removed).
- API: `src/routes/(admin)/api/admin/` — pictures (`GET`/`POST` save, `[id]` `GET`/`DELETE`, `upload` multipart `file` + `picture` JSON, `audit`, `clean`, `resequence`, `remove-missing`), users (`GET`/`POST`, `[id]` `DELETE`, `[id]/password`), backups (`GET`/`POST`, `[name]` `DELETE`, `[name]/restore`, `[name]/download`). Handlers wrap logic in `adminJson()` (`#lib/server/admin/http.ts`): throw `InputError` for a 400 `{ message }` shown to the admin. Browser side: `#lib/admin/api.ts` (throws `Error` with that message; `tryAdmin()` alerts it).
- Logic in `#lib/server/admin/` (`pictures.ts`, `users.ts`, `backups.ts`); validation shared by UI and server in `#lib/admin/validation.ts`. The server is authoritative: unique slugs (case-insensitive), rename only if the file exists and the target doesn't, uploads must really be JPEG/PNG/GIF matching the extension, the uploaded file's sanitized name becomes `FileName`, `Ts` = now on upload, files/thumbs are removed when no row uses them. Admins can't disable, delete, demote or destroy themselves; changing your own password re-issues your cookie.
- Backups: `VACUUM INTO DATA_DIR/backups/<curation|traffic>_yyyy-MM-dd_HH-mm-ss.db` (UTC); Backup Db does both. Restore takes a safety backup, closes that DB (`closeDb()` / `closeTrafficDb()`), removes `-wal`/`-shm`, copies the file; `getDb()` reopens it. Downloading `curation.db` sends a fresh snapshot.

**Traffic (Phase 5):** cookieless analytics; contract in [docs/traffic-backend.md](docs/traffic-backend.md) (see its status note).
- Browser: `#lib/tracker.ts`, called from the root layout's `afterNavigate`. It skips shallow navigations, because SvelteKit 3 reports shallow `goto` to navigation hooks with `shallow: true`. Nothing is sent for admins or when `navigator.webdriver` is set. Page names come from `page` in `#lib/nav.ts`, matching the old SPA's names.
- Server: `#lib/server/traffic/`:
  - `db.ts` opens `DATA_DIR/traffic.db`, creating it if missing (raw better-sqlite3, WAL).
  - `collector.ts` is the beacon logic. The visitor hash is SHA-256(daily salt + site + IP + UA), upper-case hex, first 32 characters, the same as .NET.
  - `user-agent.ts` uses the uap-core regexes.
  - `reports.ts`, `params.ts`, `housekeeping.ts`.
  - `client-ip.ts` reads `CF-Connecting-IP`, then `Fly-Client-IP`.
- Endpoints:
  - `POST /api/Traffic/Collect`: always 204. It reads a text/plain body of at most 4 KB and is rate-limited.
  - Reports under `(admin)/api/admin/traffic/`.
- The page is `(admin)/traffic` (`?tab=`, `?range=`). Its charts are hand-rolled SVG in `#lib/components/traffic/`.
- **Gotcha:** better-sqlite3 binds JS numbers as REAL, so integer division in SQL needs `CAST(@x AS INTEGER)`.
- E2E (`traffic.e2e.ts`) gets real beacons by redefining `navigator.webdriver` in its own browser context.

**Backups (Phase 6):** runbook: [docs/runbook.md](docs/runbook.md). Fly's daily volume snapshots (60 days) are the off-machine layer; there is no R2/off-site upload (built, then removed 2026-12-12).
- `#lib/server/admin/nightly.ts`: `runBackup` is the nightly job, started from the `init` hook at 10:30 UTC; concurrent calls share one run. It snapshots both DBs (`backupNow`), prunes local backups after 30 days and writes `DATA_DIR/backups/last-run.json`.
- Loading production data: `npm run data:prepare -- <dir> [--fix] [--warm <origin>]` runs `scripts/prepare-data.ts` (plain Node, which strips the types; logic in `#lib/server/migrate/prepare-data.ts`, which must not import `$app/*` or app config, hence `#lib/server/pic-names.ts`). Steps in the runbook.
- Endpoint `(admin)/api/admin/nightly` (`GET` last run, `POST` run now); the UI is the "Nightly backups" section of Admin → Databases.

**E2E:** `playwright.config.ts` seeds a throwaway data folder (`e2e/seed.ts` → `e2e/.data/`: DB plus generated images; users and pictures in `e2e/test-data.ts`), builds, and runs `node build` on port 4173 with test env vars. The root layout sets `html[data-hydrated]` on mount; wait for it before clicking (clicks before hydration are lost) — use `open()` / `signIn()` / `signInQuietly()` from `e2e/helpers.ts`. Two projects: `main`, then `admin` (`admin.e2e.ts`, one worker) because admin tests change the shared seeded data. A body-less POST from Playwright's `request` needs an `origin` header (CSRF check).

**Styling:** plain CSS in `src/lib/styles/` (`global.css` imports `colors.css` and `buttons.css`), loaded from `routes/+layout.svelte`. Native nesting; the small-screen breakpoint is hard-coded `max-width: 700px`.

**Deploy:** Fly app `polson` (region `sjc`), one always-on machine, volume `polson_data` at `/data`. Runtime env (`DATA_DIR`, `BODY_SIZE_LIMIT`, `PROTOCOL_HEADER`) is in `fly.toml`. Health check: `GET /healthz`.

---

# Legacy SPA (in `legacy/`)

## Commands

All commands run from `legacy/` (where its `package.json` lives):

- `npm run dev` — start dev server on port 5050
- `npm run build` — production build (`vite build` → `node bust.js`)
- `npm run check` — type-check with `svelte-check` + `tsc`
- `npm run preview` — preview production build locally
- `npm run test` / `npm run test:run` — Vitest unit tests in `src/js/` (watch / single run)
- `npm run test:browser` / `npm run test:browser:run` — Puppeteer smoke tests in `src/__tests__/`. Require `npm run dev` running and Chrome at `C:\Program Files\Google\Chrome\Application\chrome.exe`
- `npm run test:follow` — browser tests with a visible (headed) browser
- `npm run shots` — screenshots via `screenshots.js` (also needs the dev server)

Run a single unit test file: `npx vitest --run src/js/utils.test.ts`

## Architecture

**Stack:** Svelte 5 (runes only — no Svelte 4 stores), TypeScript (strict), SCSS, Vite, Vitest (jsdom) + puppeteer-core. HTTP uses a custom Fetch wrapper — there is no Axios.

**Routing:** Client-side only (no SvelteKit). [src/stores/route-store.svelte.ts](src/stores/route-store.svelte.ts) owns the route tree, syncs with `window.history`, and handles the back button. For non-admins the admin routes are filtered out of the tree, so an admin path falls back to Home. [src/App.svelte](src/App.svelte) maps the current route's `page` to a component.

**Query-string state:** Use `updateQueryStringParam(key, value)` to keep the URL in sync — it uses `replaceState` (no history entry) and updates `pageState.paramObj`; pass `undefined` to remove a param. Params in use: `p` (picture slug), `kw` (keyword filter), `newest`, `pid` (admin scroll target), `tab` (Admin/Traffic page tab), `range` (Traffic date range; absent = `30d`). `pageState.isNavFromUrl` marks navigation that came from the URL/back button so effects don't echo it back.

**Slugs:** A picture's slug is its file name minus extension — always use `getSlug()` from [src/js/utils.ts](src/js/utils.ts) and match exactly (a prefix match makes `cuisine` resolve to `cuisine-popularity.png`).

**Auth / user state:** [src/stores/user-store.svelte.ts](src/stores/user-store.svelte.ts) persists the session (`UserClientRemote`: token + `isAdmin`) in `localStorage` via [src/stores/localstorage-store.svelte.ts](src/stores/localstorage-store.svelte.ts). `getEmptyUser` is defined there (re-exported from utils) because the store calls it at module load and `utils → route-store → user-store` is an import cycle — don't move it into utils.

**HTTP client:** [src/stores/fetchclient-store.svelte.ts](src/stores/fetchclient-store.svelte.ts) is a `$derived` fetch wrapper (`getFetchClient()`) rebuilt when the token changes; it injects the Bearer header. Intercepts: 401 → `logOut()` (clears session, navigates to `/curation`), 403/429 → console warning. `postLogin` deliberately uses bare `fetch` so a wrong password's 401 doesn't trigger logout.

**API layer:** [src/js/db-ops.ts](src/js/db-ops.ts) (pictures, users, login, testing) and [src/js/db-admin-ops.ts](src/js/db-admin-ops.ts) (DB backup/restore). Conventions:
- Call `ensureOk(response)` and `await` the body inside the `try`, so error responses and parse failures land in the `catch`.
- On failure, functions log with `console.error` and return `undefined` — callers check for a falsy result and show an `alert`.
- Exceptions: `postSaveUser`/`postDestroyUser` return the server's 400 text as a validation message; `postDestroyPic` returns the raw `Response`.
- Endpoints are `/api/...` prefixed with the `baseURL` global from `index.html` (dev `https://localhost:7212`, production `https://polson.com`).

**Traffic tracking:** [src/js/tracker.ts](src/js/tracker.ts) sends cookieless pageview/leave beacons, called from `navTo`/`navFromUrl` in route-store. It uses bare `sendBeacon`/`fetch` (never `getFetchClient`) as a `text/plain` body, so there's no token, no CORS preflight and no 401 logout. It sends nothing for admins or when `navigator.webdriver` is set (Puppeteer). It must import only `user-store`, never `route-store` (import cycle). Reports are in [src/js/db-traffic-ops.ts](src/js/db-traffic-ops.ts). The backend contract is [docs/traffic-backend.md](docs/traffic-backend.md); keep it in sync with [src/types/traffic.d.ts](src/types/traffic.d.ts).

**User settings:** [src/stores/user-settings-store.svelte.ts](src/stores/user-settings-store.svelte.ts) persists per-browser preferences (`userSettings`, currently `isNewestFirst`) in `localStorage` via `localStore`; change them with `setIsNewestFirst`.

**Styling:** Global SCSS lives in [src/styles/](src/styles/), loaded from `main.ts` via `global.scss`. Colors are CSS custom properties (`--main-color`, `--color-error`, …) declared once in `_colors.scss` under `:root` — use `var(--…)`, not Sass color variables. Derived shades use relative color syntax (`hsl(from var(--x) h s calc(l + 25))`). The `*-text` variants are darkened for contrast (≥ 4.5:1); use the base colors for borders and fills. Sass-only values (the `$bp-small` breakpoint, since media queries can't use `var()`) are in `_custom-variables.scss`; components load it with `@use "../styles/custom-variables" as c`. Shared button styles are in `_buttons.scss`.

**Keywords:** (in [src/js/keyword-ops.ts](src/js/keyword-ops.ts)) `mapKeywordsAll` builds `keywordsAll` from a picture's keywords, file name and title — all lowercased with empties removed. `getKeywordsList` gives the sorted unique list used for autocomplete in `CurationMenu`. Keyword matching is exact against lowercase, so lowercase user input before filtering.

**Pages** ([src/pages/](src/pages/)):
- `Curation` — public carousel with keyword filter/autocomplete, sort toggle and modal zoom.
- `Picture` (`/picture?p=slug`, hidden from nav) — single picture with zoom/pan.
- `Curation2` — admin grid view linking to edit.
- `AdminPics` (CRUD + upload via svelte-file-dropzone) — admin-only.
- `Admin` (`/admin`) — admin-only, tabbed: Users / Databases / Keywords (`AdminUsersTab`, `AdminDbsTab`, `AdminKeywordsTab` in components). Only the active tab is mounted; the tab comes from the `tab` query param.
- `Traffic` (`/traffic`) — admin-only analytics, tabbed: Overview / Content / Sources / Audience (`components/traffic/`). Shares `components/Tabs.svelte` with `Admin`; charts are hand-rolled SVG (no chart library).
- `Testing` — admin-only sandbox (admin/secured value checks); intentionally kept.

**Components:** `carousel/Carousel.svelte` is a custom snippet-based carousel (its window ←/→ handler skips form fields). `Modal.svelte` closes on Escape via a window listener unless `disableHideModal`. `EditPic`/`EditUser` keep a local copy of the row and re-sync it from props via `$effect` except while editing.

**Types:** Ambient global types live in [src/types/](src/types/) — `models.d.ts` is generated from the .NET backend (`tools/make-ts-models/`, gitignored); `main.d.ts` holds frontend types.

## Gotchas

- **Vite config:** only `vite.config.ts` should exist. Vite loads `vite.config.js` before `.ts`, so a stray emitted `.js` would silently override it for dev/build. `tsconfig.node.json` sends its declaration output to `node_modules/.tmp/` for this reason.
- **Vitest pool:** `vite.config.ts` sets `pool: 'vmThreads'`; the default pool fails every suite ("Vitest failed to find the current suite") with vitest 5.1 on Node 24. Don't remove it without re-checking.
- **Svelte 5 touch events:** `ontouchstart`/`ontouchmove` handlers are passive, so `preventDefault()` is ignored — use CSS `touch-action` instead.
- **Build:** `bust.js` patches `dist/index.html` after `vite build`: it sets `baseURL` to production, `appIsProduction = true`, and `appVersionKey` to a timestamp. Running `vite build` alone leaves a dev-configured `dist/`. Do not manually edit `dist/index.html`. `bust.js` uses Windows paths.

## Known issues to ignore

Don't report or fix these in reviews:

- **Soft-deleted pics stay in the Curation carousel:** `updatePicItem` in `Curation.svelte` removes a pic only when it was destroyed (`fileName === ""` and `isDeleted`). A pic flagged "Is Deleted" from the edit bar stays visible until reload. This is intentional.
