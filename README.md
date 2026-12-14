# Polson Curation

The curated pictures site at https://polson.com: a public picture carousel with keyword search, single-picture pages, an RSS feed, admin pages for pictures and users, database backups and cookieless traffic analytics.

One SvelteKit app (Svelte 5, TypeScript, Node) with SQLite, hosted on Fly.io behind Cloudflare.

## Develop

Requires Node 24.

```sh
npm install
cp .env.example .env        # then set SESSION_SECRET
npm run dev                 # http://localhost:5050
```

Local data lives in `data/` (gitignored): `curation.db`, `traffic.db` and `pics/`, the same layout as the Fly volume.

## Test

```sh
npm run check               # types
npm run test:run            # unit tests (Vitest)
npm run test:e2e            # browser tests (Playwright, uses installed Chrome)
```

## Deploy

```sh
fly deploy
```

Fly app `polson`, one machine with the volume `polson_data` mounted at `/data`. Backups, restores and loading data: [docs/runbook.md](docs/runbook.md).

## More

- [CLAUDE.md](CLAUDE.md): architecture and conventions.
- [docs/migration-plan.md](docs/migration-plan.md): how this app replaced the old Svelte SPA and .NET API (December 2026).
- [docs/traffic-backend.md](docs/traffic-backend.md): the traffic analytics data format and API.
