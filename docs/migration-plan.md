# Migration plan: CurationFront + CurationBack → one SvelteKit app on Fly.io

Status: **done 2026-12-14** (approved 2026-12-11). Phases 1–6 built, deployed to polson.fly.dev and tested with a copy of the production data (306 pictures, loaded 2026-12-12). Phase 7 cutover on 2026-12-14: Fly certificates for polson.com and www.polson.com, then the Cloudflare records switched to Fly; the final data copy (Cutover step 2) was skipped by decision, so production rolled forward with the data already on Fly. Phase 8: docs rewritten for the single app and `legacy/` removed (it stays in git history). Still to do outside the repo: keep Azure as a fallback until about 2026-12-28, then decommission it and archive CurationBack.
Branch: `migration/sveltekit` (from `feature/app-styles`).

## Goal

Replace the Svelte SPA (CurationFront) and the ASP.NET Core API (CurationBack, Azure) with a single
SvelteKit 3 / TypeScript app hosted on Fly.io, keeping the current look, features, data and public URLs.

## Decisions

| Topic | Decision |
|---|---|
| Framework | SvelteKit 3.x (3.5.2 at time of writing), Svelte 5 runes, TypeScript strict, `@sveltejs/adapter-node` |
| Scaffold | Fresh `npx sv create`; port components/pages into it rather than converting the old structure |
| Styling | Plain modern CSS: custom properties (existing `_colors.scss` palette), native nesting, relative color syntax, Svelte scoped styles. Breakpoints hard-coded. No SASS, no Tailwind |
| Database | Keep SQLite and the existing schema — `curation.db` and `traffic.db` copy over unchanged. Access via `better-sqlite3` + Drizzle (schema declared to match the existing tables, no data conversion). WAL mode on (Azure network share no longer applies) |
| Images | On the Fly volume (`/data/pics`), served at `/pics/<file>` as today. ~80 files / 32 MB — object storage not warranted |
| Thumbnails | Generated with `sharp` on first request (no backfill needed): WebP at 480 and 1200 px wide, served at `/thumbs/<width>/<file>.webp`, cached under `/data/thumbs/` (derived data, not backed up). Remade when the original is newer. Originals kept for zoom/download |
| Auth | httpOnly, Secure, SameSite=Lax session cookie (HMAC-signed user id + expiry, bound to the password hash; no session table) replacing the localStorage bearer token. Existing BCrypt "enhanced" hashes verified in Node (SHA-384 pre-hash → bcrypt) so current passwords keep working — verified against hashes from the real .NET library (unit test) |
| Users | Admin-only creation; public `Register` removed |
| Traffic | Keep, including existing `traffic.db` history. Same cookieless design, daily-salt visitor hash, retention job, per-IP rate limit |
| Testing page | Kept (re-pointed at the new server endpoints) |
| Hosting | Fly.io app `polson` (`polson.fly.dev`), region `sjc` (San Jose), one always-on machine, one volume |
| DNS | polson.com stays proxied through Cloudflare (see Cutover) |
| Tests | Vitest for units; Playwright replaces Puppeteer for browser smoke tests |

## URLs that must keep working

| URL | Notes |
|---|---|
| `/api/pictures/Rss` | RSS feed, **same URL**. Items keep linking to `/pics/<file>` and `/picture?p=<slug>` |
| `/pics/<file>` | Original images (RSS enclosures and external links) |
| `/curation`, `/picture?p=<slug>` | Public pages; `p`, `kw` and `newest` query params unchanged |
| Admin pages | `/admin?tab=`, `/traffic?tab=&range=`, AdminPics, Curation2, Testing |

## Target structure (outline)

```
src/
  hooks.server.ts            session cookie → event.locals.user; admin guard for admin routes
  lib/server/db/             better-sqlite3 connections, Drizzle schema (pictures, users, traffic)
  lib/server/pics.ts         file ops on /data/pics (replaces PicFileOps), thumbnail generation
  lib/server/auth.ts         bcrypt-enhanced verify/hash, session sign/verify
  lib/server/traffic/        collector, reports, housekeeping (replaces TrafficCollector etc.)
  lib/server/admin/backups.ts  snapshot, list, restore (nightly.ts: the daily job)
  lib/components/            ported components (Carousel, Modal, Tabs, EditPic, traffic charts…)
  routes/
    curation/ picture/ admin/ traffic/ adminpics/ curation2/ testing/  (+page.svelte / +page.server.ts)
    api/pictures/Rss/+server.ts
    pics/[file]/+server.ts   streams originals + thumbnails with cache headers
    api/traffic/collect/+server.ts
```

Server load functions and form actions replace most of `db-ops.ts`; the custom fetch wrapper,
hand-rolled router, `bust.js`, `baseURL`, CORS config and generated `models.d.ts` all go away.

Rules for the port:
- No per-user state in module-level `$state` (shared across requests on the server). User comes from `locals` → page data.
- `localStorage` only in the browser (user settings such as `isNewestFirst`).
- Slug lookup is an **exact** match on file name minus extension (the old `GetBySlug` prefix match is dropped).
- `BODY_SIZE_LIMIT` raised for uploads (e.g. 25 MB).
- Client IP from `CF-Connecting-IP` (only trusted when the request came through Cloudflare); never stored raw.

## Backups

1. **Nightly** (in-app scheduled job, 10:30 UTC): `VACUUM INTO` snapshots of both DBs into `/data/backups/`; keep 30 days. (Off-site copies to Cloudflare R2 were built, then dropped on 2026-12-12: Fly snapshots are the backup.)
2. **On demand**: Admin → Databases tab keeps "Backup now", lists backups, downloads and restores. Local (`/data/backups/`, `VACUUM INTO`; restore backs up first).
3. **Fly volume snapshots** (daily, built-in) carry everything (DBs, snapshots, pictures) off the machine; retention 60 days. All layers are on Fly; the runbook covers keeping an occasional copy elsewhere.
4. Restore runbook: [runbook.md](runbook.md), tested once before cutover.

## Phases

1. **Scaffold** — `sv create`, adapter-node, Vitest, Playwright, CSS base (palette, buttons, layout), Dockerfile/`fly.toml`.
2. **Data layer** — Drizzle schema over copies of the production DBs; auth (verify existing hashes); session cookie; admin guard.
3. **Public pages** — Curation (carousel, keyword filter/autocomplete, sort, modal zoom), Picture (SSR with title + Open Graph tags), RSS, `/pics` serving, thumbnails.
4. **Admin** — the admin "Edit" link in the Curation info bar (EditPic modal), AdminPics (CRUD, upload with native drag-and-drop, rename, audit/clean/resequence/remove-missing), Curation2, Admin tabs (Users / Databases / Keywords), Testing.
5. **Traffic** — collector endpoint, beacons (same-origin, no CORS workaround), reports, Traffic page and charts, housekeeping.
6. **Ops** — backups, restore runbook, `fly secrets set SESSION_SECRET=...`, create volume `polson_data`, Fly deploy to `polson.fly.dev`, full test pass against copied production data.
7. **Cutover** — see below.
8. **Docs & cleanup** — rewrite CLAUDE.md/README for the single app, archive CurationBack, retire Azure.

## Data migration

1. Admin: download production `curation.db` and `traffic.db` (existing Databases tab) and the `wwwroot/pics` folder.
2. `npm run data:prepare -- <folder> [--fix]` (`scripts/prepare-data.ts`): set WAL, check schema (no new columns were needed), file presence with exact letter case, keywords, slugs and an admin login.
3. Upload to the Fly volume (`fly ssh sftp`), restart, then `--warm https://polson.fly.dev` to make the thumbnails, and smoke test. Steps: [runbook.md](runbook.md) "Loading production data".

## Cutover

1. Several days before: test fully on `polson.fly.dev`; add the Fly certificate for `polson.com` using DNS validation (`_acme-challenge` CNAME at Cloudflare), since the proxied record hides Fly from HTTP validation.
2. Freeze admin edits on Azure; take the final DB + pics copy; load it onto Fly.
3. Point the Cloudflare `polson.com` record at the Fly app (keep proxied; SSL/TLS mode **Full (strict)**).
4. Verify pages, login, upload, RSS, traffic collection. Purge Cloudflare cache.
5. Keep Azure running (read-only) for 1–2 weeks as fallback, then decommission.

**Proxy recommendation:** stay proxied. It caches `/pics` and thumbnails at the edge, hides the origin and
absorbs abuse. Cost is the DNS-validated certificate and reading `CF-Connecting-IP`, both handled above.

## Open items

- Staging: assumed none — `polson.fly.dev` serves as staging before cutover.
- Audit tools (CleanPics, RemoveMissing, Resequence): assumed kept.
