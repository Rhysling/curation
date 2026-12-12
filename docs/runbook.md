# Runbook: backups, restore and Fly setup

For whoever runs polson.com. Fly app `polson` (region `sjc`), one machine, volume `polson_data` mounted at `/data`.

## What is on the volume

| Path | What |
| --- | --- |
| `/data/curation.db` | pictures and users (required: the app won't serve pages without it) |
| `/data/traffic.db` | analytics (created empty if missing) |
| `/data/pics/` | original pictures |
| `/data/thumbs/` | WebP thumbnails; remade on demand, never backed up |
| `/data/backups/` | local DB snapshots (`curation_yyyy-MM-dd_HH-mm-ss.db`, `traffic_...`, UTC) and `last-run.json` |

## Backup layers

1. **Nightly job (in the app), 10:30 UTC.**
   - Snapshots both DBs into `/data/backups/` (`VACUUM INTO`).
   - Deletes local snapshots older than **30 days**.
   - The outcome is shown in **Admin → Databases → Nightly backups**. Check there now and then. A failed run shows its error in red.
2. **On demand.** Admin → Databases:
   - "Backup Db" snapshots both DBs.
   - "Run Backup Now" runs the nightly job (snapshots plus pruning).
3. **Fly volume snapshots.** Fly snapshots the whole volume daily: DBs, local snapshots and pictures. Retention is 60 days (see Setup).

Every layer lives on Fly, so losing the Fly account or the region loses them all. As a hedge, now and then keep a copy on your own computer (see [Copy off Fly](#copy-off-fly)).

## Restore

### A database, from a local backup (the usual case)

Admin → Databases → Restore on a `curation_…` or `traffic_…` row.

Every restore first takes a safety snapshot of the current DB, so a restore can be undone by restoring that snapshot. Restoring `curation.db` brings back users and passwords as they were then, which may sign you out.

### A deleted picture, or anything older than 30 days

Restore a Fly snapshot to a **new** volume and copy what you need from it. This leaves the live site alone.

```sh
fly volumes snapshots list <vol-id>               # pick a snapshot from before the loss
fly volumes create polson_restore --snapshot-id <snapshot-id> --region sjc -a polson
fly machine run alpine --volume <new-vol-id>:/restore -a polson --rm -- sleep 3600
fly ssh sftp shell -a polson --machine <temp-machine-id>
get /restore/pics/<file>                          # or /restore/backups/<db file>
```

1. Upload a picture again on Admin Pics. For a DB file, put it into `/data/backups/` on the live machine (`fly ssh sftp shell -a polson`, then `put <file> /data/backups/<file>`) and restore it from Admin → Databases.
2. Destroy the temporary machine and volume (`fly machine destroy <id> --force`, `fly volumes destroy <new-vol-id>`).

### The whole volume, from a Fly snapshot

Use this when the volume is damaged or a bad change hit both DBs and the pictures.

```sh
fly volumes list -a polson                        # note the volume id (vol_...)
fly volumes snapshots list <vol-id>               # pick a snapshot id
fly volumes create polson_data --snapshot-id <snapshot-id> --region sjc -a polson
fly machine list -a polson                        # note the machine id
fly machine clone <machine-id> --attach-volume <new-vol-id>:/data -a polson
fly machine destroy <old-machine-id> --force -a polson
```

1. Check the site.
2. Destroy the old volume (`fly volumes destroy <old-vol-id>`) only once you no longer need it.

### Disaster: volume and snapshots gone

Start from the newest copy kept off Fly:

1. Create the volume and deploy (see Setup).
2. Copy the files onto the volume under their live names:
   ```sh
   fly ssh sftp shell -a polson
   put curation_2026-12-11_10-30-00.db /data/curation.db
   put traffic_2026-12-11_10-30-00.db /data/traffic.db
   ```
   Upload each picture into `/data/pics/` the same way.
3. Restart the app: `fly machine restart <machine-id> -a polson`.
4. Thumbnails rebuild as pages are viewed.

## Copy off Fly

- **Databases:** Admin → Databases → Download on the live `curation.db` (sends a fresh snapshot) and `traffic.db`, or on any backup row.
- **Pictures:** `fly ssh sftp get` each new picture from `/data/pics/` to your computer. Pictures change rarely, so this is only needed after uploads.

## Loading production data

Used for the first load onto Fly (and again for the final copy at cutover).

1. **Get a copy** of the old site's data into an empty folder, e.g. `D:\polson-import\`:
   - Admin → Databases on the old site: download `curation.db` and `traffic.db`.
   - The old site's `wwwroot/pics` folder, as `pics\`.
2. **Check it** (from the repo; this changes the copy, so never point it at `data\` or the only copy):
   ```sh
   npm run data:prepare -- D:/polson-import
   ```
   It switches both DBs to WAL and folds their logs in. It checks that:
   - the tables and columns are the ones the app reads, and each DB passes `integrity_check`;
   - every picture's file exists with exactly that letter case (Linux on Fly is case-sensitive, Azure was not);
   - keywords are valid JSON, no two pictures share a slug, and there is an admin who can sign in.

   **Errors** would break the site and must be fixed. **Warnings** are for you to judge, e.g. unused files, which Admin Pics → Clean List adds later. Run again with `--fix` to rename files to the case the DB uses and to flag pictures whose file is gone as IsMissing (hidden). It exits 1 while errors remain.
3. **Upload and swap** (bash, from the folder above; Windows has `tar`):
   ```sh
   tar -cf polson-data.tar curation.db traffic.db pics
   fly ssh sftp shell -a polson
   » put polson-data.tar /data/import.tar
   fly ssh console -a polson -C "sh -c 'cd /data && mkdir import && tar -xf import.tar -C import && rm -rf pics thumbs curation.db* traffic.db* && mv import/* . && rmdir import && rm import.tar'"
   fly machine restart <machine-id> -a polson
   ```
   Restart right after the swap. The running app still holds the old `traffic.db` open, and the restart makes it open the new files.

   **At cutover**, take a safety copy first: Admin → Databases → Backup Db, then download both files.
4. **Warm the thumbnails** so the first visitors don't wait for them:
   ```sh
   npm run data:prepare -- D:/polson-import --warm https://polson.fly.dev
   ```
5. **Smoke test:**
   - Curation, Picture and RSS load.
   - Sign in, then check Admin Pics → Check Pics (no missing files) and the Traffic page.

## Setup (once)

```sh
fly volumes create polson_data --region sjc --size 3 --snapshot-retention 60 -a polson
fly secrets set SESSION_SECRET="$(openssl rand -base64 48)" -a polson
fly deploy
```

For an existing volume, set retention with `fly volumes update <vol-id> --snapshot-retention 60`.

Changing `SESSION_SECRET` signs everyone out.
