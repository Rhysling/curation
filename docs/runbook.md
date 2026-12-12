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

1. **Nightly job (in the app), 10:30 UTC.** It does the following:
   - Snapshots both DBs into `/data/backups/`.
   - If R2 is configured, uploads the snapshots to `db/` in the bucket and mirrors `/data/pics` to `pics/`. Only new or changed files are uploaded. A picture deleted on the site is moved to `pics-removed/<day>/` in the bucket, not deleted.
   - Deletes local snapshots, `db/` snapshots and `pics-removed/` days older than **30 days**.
   - The outcome is shown at the top of **Admin → Databases → Nightly & off-site backups**. Check there now and then. A failed run shows its error in red.
2. **On demand.** Admin → Databases:
   - "Backup Db" snapshots locally.
   - "Run Backup Now" runs the whole nightly job.
3. **Fly volume snapshots.** Fly takes them daily. Retention is set to 60 days (see Setup).

## Restore

### A database, from a local or R2 backup (the usual case)

Admin → Databases:
- **Local backups list:** Restore on a `curation_…` or `traffic_…` row.
- **Off-site list (R2):** Restore copies that backup into the local list, then restores it.

Every restore first takes a safety snapshot of the current DB, so a restore can be undone by restoring that snapshot. Restoring `curation.db` brings back users and passwords as they were then, which may sign you out.

To keep a copy on your own computer, use Download on either list.

### Pictures

If pictures are missing on the volume, go to Admin → Databases and click **Restore Missing Pictures**. It copies every picture in R2 `pics/` that `/data/pics` lacks and doesn't overwrite existing files.

To bring back a picture that was deleted on the site, use the Cloudflare dashboard → R2 → the bucket → `pics-removed/<day>/`:
1. Download the file.
2. Upload it on Admin Pics.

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
3. Afterwards, run "Run Backup Now" and "Restore Missing Pictures" to catch up anything newer in R2.

### Disaster: empty volume, R2 intact

1. Download the newest `db/curation_…db` and `db/traffic_…db` from R2 (Cloudflare dashboard).
2. Copy them onto the volume under their live names:
   ```sh
   fly ssh sftp shell -a polson
   put curation_2026-12-11_10-30-00.db /data/curation.db
   put traffic_2026-12-11_10-30-00.db /data/traffic.db
   ```
3. Restart the app: `fly machine restart <machine-id> -a polson`.
4. Sign in, then Admin → Databases → **Restore Missing Pictures** (it downloads every picture from R2).
5. Thumbnails rebuild as pages are viewed.

## Setup (once)

### Fly

```sh
fly volumes create polson_data --region sjc --size 3 --snapshot-retention 60 -a polson
fly secrets set SESSION_SECRET="$(openssl rand -base64 48)" -a polson
fly deploy
```

For an existing volume, set retention with `fly volumes update <vol-id> --snapshot-retention 60`.

Changing `SESSION_SECRET` signs everyone out.

### Cloudflare R2

1. Create the bucket in Cloudflare dashboard → R2, e.g. `polson-backups`. Keep it private, with no public access.
2. Create a token: R2 → Manage API tokens → Create API token:
   - permission **Object Read & Write**;
   - applied to **that bucket only**.
3. Note the Access Key ID and Secret Access Key (shown once) and your Account ID.
4. Give them to the app:
   ```sh
   fly secrets set R2_ACCOUNT_ID=... R2_ACCESS_KEY_ID=... R2_SECRET_ACCESS_KEY=... R2_BUCKET=polson-backups -a polson
   ```
   Setting secrets restarts the machine.
5. Admin → Databases → **Run Backup Now**. The first run uploads every picture. Check the status line.

If any of the four `R2_*` values is missing, the app still makes local snapshots nightly and says "R2 is not configured".

For local development, the same variables can go in `.env` (point `R2_BUCKET` at a separate test bucket).
