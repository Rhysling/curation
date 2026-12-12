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

## Setup (once)

```sh
fly volumes create polson_data --region sjc --size 3 --snapshot-retention 60 -a polson
fly secrets set SESSION_SECRET="$(openssl rand -base64 48)" -a polson
fly deploy
```

For an existing volume, set retention with `fly volumes update <vol-id> --snapshot-retention 60`.

Changing `SESSION_SECRET` signs everyone out.
