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
