# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

Polson curated pictures: one SvelteKit 3 app (Svelte 5 runes, TypeScript, adapter-node) serving the public picture pages, the admin pages and the API, with SQLite on a Fly.io volume. It replaced a Svelte SPA (CurationFront) plus a .NET API on Azure (CurationBack) in December 2026; the history is in [docs/migration-plan.md](docs/migration-plan.md) and in git (the old SPA was under `legacy/` until Phase 8).

**Layout:** `src/` (app), `static/`, `e2e/` (Playwright), `scripts/` (ops scripts), `docs/`, `vite.config.ts`, `Dockerfile`, `fly.toml`. `data/` (gitignored) is the local copy of the Fly volume: `curation.db`, `traffic.db`, `pics/`.

## Commands

- `npm run dev` — dev server on port 5050
- `npm run build` / `npm run preview` / `npm start` (runs `build/` with Node)
- `npm run check` — `svelte-kit sync` + `svelte-check`
- `npm run test` / `npm run test:run` — Vitest unit tests (`src/**/*.test.ts`)
- `npm run test:e2e` / `npm run test:e2e:headed` — Playwright tests in `e2e/`; builds and serves on port 4173 itself; uses installed Chrome (`channel: 'chrome'`), no browser download
- `npm run data:prepare -- <dir> [--fix] [--warm <origin>]` — check/prepare a data folder before loading it onto Fly (see Backups)

## SvelteKit 3 specifics

- No `svelte.config.js`: kit options (adapter etc.) go in `sveltekit({...})` in `vite.config.ts`.
- `#lib/...` (package.json `imports`) replaces `$lib`; import TS files **with** the extension: `import { x } from '#lib/nav.ts'`.
- Env vars are declared in `src/env.ts` with `defineEnvVars` and imported from `$app/env/private` / `$app/env/public` (no `$env/*` modules). `$app/env` gives `browser`/`dev`/`building`.
- Hook types (`Handle` etc.) come from `@sveltejs/kit/hooks`, not `@sveltejs/kit`.
- `goto()` to a URL with no matching route throws `navigation_route_missing` (no full-page fallback).
- The CSRF origin check also covers body-less POSTs, so a server run outside Fly needs `ORIGIN` set (e2e does this) or every `fetch(..., { method: 'POST' })` without a JSON body gets 403.
- The build validates `src/env.ts`: required non-static vars need a value at build time (the Dockerfile passes a placeholder `SESSION_SECRET`; non-static values are read at startup, never inlined).
- Svelte 5 `ontouchstart`/`ontouchmove` handlers are passive, so `preventDefault()` is ignored — use CSS `touch-action` instead.

## Data

`#lib/server/db/` — `better-sqlite3` + Drizzle over the `curation.db` tables inherited from the .NET back end (PascalCase columns, no Drizzle migrations; `schema.sql` is the matching DDL for empty/test DBs). `getDb()` opens `DATA_DIR/curation.db` lazily and sets WAL. Dev: `.env` holds `SESSION_SECRET` (see `.env.example`).

## Auth

`#lib/server/auth/`.
- Passwords: `password.ts` is compatible with BCrypt.Net-Next `EnhancedHashPassword` (SHA-384 → base64 → bcrypt, cost 13), so the hashes carried over from the .NET back end verify. Vectors from the real .NET library are in `password.test.ts`.
- Session: httpOnly SameSite=Lax cookie `session` = `<userId>.<expiresAt>.<HMAC>` (10 days). The HMAC covers the user's current `PwHash`, so a password change ends other sessions. No session table; `hooks.server.ts` re-reads the user each request (disabled/deleted/demoted take effect at once) and sets `locals.user` (`App.SessionUser`, never the hash). Root layout passes it as `page.data.user`. Changing `SESSION_SECRET` signs everyone out.
- Login: `POST /api/auth/login` `{ email, pw }` (emails case-insensitive; disabled, deleted and password-less users refused with the same message; 10 failures per email per 15 min → 429). `POST /api/auth/logout`. UI: `SignIn.svelte` modal from the footer; sign-out does a full page load to `/curation`.
- **Admin-only = put it in `src/routes/(admin)/`.** `hooks.server.ts` guards the whole group (pages redirect Home, `/api/...` gets 403), covering pages, actions and `+server` endpoints. Signed-in-only endpoints outside the group check `locals.user` themselves (see `api/test/secured`).

## Pictures

Shared code in `#lib/pictures.ts` and `#lib/keywords.ts`: `PublicPicture` type, `getSlug` (file name minus extension; **always match slugs exactly** — a prefix match makes `cuisine` resolve to `cuisine-popularity.png`), image URLs (`picUrl`, `thumbUrl`, `thumbSrcset`), `orderBySeq`/`orderByTs` (return new arrays), keyword matching (`getKeywordsAll` = keywords + file-name parts + title words, lowercase; `filterByKeyword`, `getSuggestions`, `getKeywordsSummary`). Server queries: `#lib/server/pictures.ts` (public = not deleted and not missing, in seq order).

**Images:** `/pics/<file>` serves any file in `DATA_DIR/pics` (`pic-files.ts`: name validation, ETag/304, 1 h cache — files can be replaced under the same name). `/thumbs/<480|1200>/<file>.webp` (`thumbs.ts`) makes WebP thumbnails with sharp on first request into `DATA_DIR/thumbs/`, remade when the original is newer; `deleteThumbs(fileName)` after a rename/replace/delete. Thumbnails never enlarge, so a picture narrower than 1200 px has a "1200" thumb that is smaller than its srcset `w` descriptor says: give `<img srcset>` an explicit CSS width, or the browser renders it too small.

**Old URLs:** `src/hooks.ts` `reroute` accepts any letter case for the URLs kept from the old site, listed in `#lib/legacy-paths.ts` (ASP.NET routes ignored case).

**RSS:** `GET /api/pictures/Rss` (`rss.ts`). Item link/guid must stay `<origin>/curation?p=<slug>` or feed readers re-show old items.

## Curation page

State (`kw`, `p`, `newest`) is read from the URL once and written back with `goto(url, { shallow: true, replace: true })`; the server load doesn't read the query, so these never reload data. **Gotcha:** after Back, `page.url` is the URL the history entry was first loaded with, not the shallow-updated one — read `location` in the browser (see the `initial` block). Newest-first is a `newestFirst` cookie (so SSR renders it), carried over once from the old SPA's `localStorage.userSettings`. The carousel's index is bindable (page owns it); it captures the pointer only after a 10 px swipe so clicks reach the slide; its ←/→ handler skips form fields and dialogs. `/curation?p=` and `/picture?p=` render Open Graph tags server-side.

The slide picture is a `<button>`, as is the Picture page's; the global button styles in `buttons.css` nest under `a.button, button` (specificity of `a.button`), so a component override of their hover/focus look needs extra specificity (see `.enlarge-img`).

## Admin

Pages `(admin)/admin-pics` (`?pid=` scrolls to a row), `(admin)/curation2`, `(admin)/admin` (`?tab=users|dbs|keywords`), `(admin)/traffic`, `(admin)/testing`; components in `#lib/components/admin/`. Admins also get an "Edit" link in the Curation info bar (`EditPicModal`, loads the admin record when mounted; a soft-deleted picture stays on screen until reload, a destroyed one is removed).
- API: `src/routes/(admin)/api/admin/` — pictures (`GET`/`POST` save, `[id]` `GET`/`DELETE`, `upload` multipart `file` + `picture` JSON, `audit`, `clean`, `resequence`, `remove-missing`), users (`GET`/`POST`, `[id]` `DELETE`, `[id]/password`), backups (`GET`/`POST`, `[name]` `DELETE`, `[name]/restore`, `[name]/download`), `nightly`, `traffic/*`. Handlers wrap logic in `adminJson()` (`#lib/server/admin/http.ts`): throw `InputError` for a 400 `{ message }` shown to the admin. Browser side: `#lib/admin/api.ts` (throws `Error` with that message; `tryAdmin()` alerts it).
- Logic in `#lib/server/admin/` (`pictures.ts`, `users.ts`, `backups.ts`, `nightly.ts`); validation shared by UI and server in `#lib/admin/validation.ts`. The server is authoritative: unique slugs (case-insensitive), rename only if the file exists and the target doesn't, uploads must really be JPEG/PNG/GIF matching the extension, the uploaded file's sanitized name becomes `FileName`, `Ts` = now on upload, files/thumbs are removed when no row uses them. Admins can't disable, delete, demote or destroy themselves; changing your own password re-issues your cookie. Users are created by admins only (no public registration).
- Backups: `VACUUM INTO DATA_DIR/backups/<curation|traffic>_yyyy-MM-dd_HH-mm-ss.db` (UTC); Backup Db does both. Restore takes a safety backup, closes that DB (`closeDb()` / `closeTrafficDb()`), removes `-wal`/`-shm`, copies the file; `getDb()` reopens it. Downloading `curation.db` sends a fresh snapshot.

## Traffic

Cookieless analytics. The data format and API contract are in [docs/traffic-backend.md](docs/traffic-backend.md) (written for the .NET back end; its status note lists what differs here).
- Browser: `#lib/tracker.ts`, called from the root layout's `afterNavigate`. It skips shallow navigations, because SvelteKit 3 reports shallow `goto` to navigation hooks with `shallow: true`. Nothing is sent for admins or when `navigator.webdriver` is set. Page names come from `page` in `#lib/nav.ts`.
- Server: `#lib/server/traffic/`:
  - `db.ts` opens `DATA_DIR/traffic.db`, creating it if missing (raw better-sqlite3, WAL).
  - `collector.ts` is the beacon logic. The visitor hash is SHA-256(daily salt + site + IP + UA), upper-case hex, first 32 characters, the same as .NET.
  - `user-agent.ts` uses the uap-core regexes.
  - `reports.ts`, `params.ts`, `housekeeping.ts` (runs from the `init` hook: 30 s after start, then every 24 h).
  - `client-ip.ts` reads `CF-Connecting-IP`, then `Fly-Client-IP`.
- Endpoints:
  - `POST /api/Traffic/Collect`: always 204. It reads a text/plain body of at most 4 KB and is rate-limited.
  - Reports under `(admin)/api/admin/traffic/`.
- The page is `(admin)/traffic` (`?tab=`, `?range=`). Its charts are hand-rolled SVG in `#lib/components/traffic/`.
- **Gotcha:** better-sqlite3 binds JS numbers as REAL, so integer division in SQL needs `CAST(@x AS INTEGER)`.
- E2E (`traffic.e2e.ts`) gets real beacons by redefining `navigator.webdriver` in its own browser context.

## Backups

Runbook: [docs/runbook.md](docs/runbook.md). Fly's daily volume snapshots (60 days) are the off-machine layer; there is no off-site upload.
- `#lib/server/admin/nightly.ts`: `runBackup` is the nightly job, started from the `init` hook at 10:30 UTC; concurrent calls share one run. It snapshots both DBs (`backupNow`), prunes local backups after 30 days and writes `DATA_DIR/backups/last-run.json`. The UI is the "Nightly backups" section of Admin → Databases.
- Loading a data folder onto Fly: `npm run data:prepare` runs `scripts/prepare-data.ts` (plain Node, which strips the types; logic in `#lib/server/migrate/prepare-data.ts`, which must not import `$app/*` or app config, hence `#lib/server/pic-names.ts`). Steps in the runbook.

## E2E

`playwright.config.ts` seeds a throwaway data folder (`e2e/seed.ts` → `e2e/.data/`: DB plus generated images; users and pictures in `e2e/test-data.ts`), builds, and runs `node build` on port 4173 with test env vars. The root layout sets `html[data-hydrated]` on mount; wait for it before clicking (clicks before hydration are lost) — use `open()` / `signIn()` / `signInQuietly()` from `e2e/helpers.ts`. Two projects: `main`, then `admin` (`admin.e2e.ts`, one worker) because admin tests change the shared seeded data. A body-less POST from Playwright's `request` needs an `origin` header (CSRF check).

## Styling

Plain CSS in `src/lib/styles/` (`global.css` imports `colors.css` and `buttons.css`), loaded from `routes/+layout.svelte`. Native nesting; the small-screen breakpoint is hard-coded `max-width: 700px`. Colors are custom properties (`--main-color`, `--color-error`, …); derived shades use relative color syntax (`hsl(from var(--x) h s calc(l + 25))`); the `*-text` variants are darkened for contrast (≥ 4.5:1), so use the base colors for borders and fills.

## Deploy

Fly app `polson` (region `sjc`), one always-on machine, volume `polson_data` at `/data`. Served at https://polson.com (and www) through Cloudflare's proxy (SSL/TLS Full (strict); Fly certificates for both names are DNS-validated via `_acme-challenge` CNAMEs), and at https://polson.fly.dev directly. Runtime env (`DATA_DIR`, `BODY_SIZE_LIMIT`, `PROTOCOL_HEADER`) is in `fly.toml`; `SESSION_SECRET` is a Fly secret. Deploy with `fly deploy`. Health check: `GET /healthz`. After replacing files under `/pics`, purge them in Cloudflare (it caches them at the edge).

## Known issues to ignore

Don't report or fix these in reviews:

- **Soft-deleted pics stay in the Curation carousel:** a picture flagged "Is Deleted" from the Curation edit link stays on screen until reload (`onPicSaved` in `routes/curation/+page.svelte` only replaces it; `onPicDestroyed` removes a destroyed one). This is intentional.
