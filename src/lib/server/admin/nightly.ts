import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { backupNow, backupsDir, backupTime, DB_KINDS, isBackupName } from './backups.ts';

/*
	Nightly backups (docs/runbook.md). Each run VACUUMs INTO local snapshots of curation.db and
	traffic.db (DATA_DIR/backups/, on the volume), then prunes local backups older than
	RETENTION_DAYS. Fly's daily volume snapshots (60 days) carry these copies, the pictures and
	everything else off the machine.
*/

export const RETENTION_DAYS = 30;
const DAY_MS = 86_400_000;
/** Daily run time, UTC: 10:30 is 2:30 or 3:30 in the morning in California. */
const RUN_AT_UTC = { hour: 10, minute: 30 };

export type BackupRun = {
	at: string;
	ok: boolean;
	message: string;
	pruned: number;
};

const statusFile = () => path.join(backupsDir(), 'last-run.json');

export const readLastRun = async (): Promise<BackupRun | null> => {
	try {
		return JSON.parse(await readFile(statusFile(), 'utf8')) as BackupRun;
	} catch {
		return null;
	}
};

const pruneLocal = async (cutoff: number) => {
	let n = 0;
	const files = (await readdir(backupsDir()).catch(() => [] as string[])).filter(isBackupName);
	for (const f of files)
		if (backupTime(f).getTime() < cutoff) {
			await rm(path.join(backupsDir(), f), { force: true });
			n++;
		}
	return n;
};

let running: Promise<BackupRun> | null = null;

/** Runs the backup now (nightly, or Admin → Databases). Concurrent calls share one run. */
export const runBackup = (now = new Date()): Promise<BackupRun> =>
	(running ??= doRun(now).finally(() => (running = null)));

const doRun = async (now: Date): Promise<BackupRun> => {
	const run: BackupRun = { at: now.toISOString(), ok: false, message: '', pruned: 0 };
	try {
		const names: string[] = [];
		for (const kind of DB_KINDS) names.push(await backupNow(kind));
		run.pruned = await pruneLocal(now.getTime() - RETENTION_DAYS * DAY_MS);
		run.ok = true;
		run.message = `Backed up ${names.join(', ')}.`;
	} catch (e) {
		run.message = e instanceof Error ? e.message : String(e);
	}
	await mkdir(backupsDir(), { recursive: true });
	await writeFile(statusFile(), JSON.stringify(run, null, '\t')).catch(() => {});
	return run;
};

let scheduled = false;

const msUntilNextRun = (now = new Date()) => {
	const next = new Date(now);
	next.setUTCHours(RUN_AT_UTC.hour, RUN_AT_UTC.minute, 0, 0);
	if (next <= now) next.setUTCDate(next.getUTCDate() + 1);
	return next.getTime() - now.getTime();
};

/** Starts the daily run (from hooks.server.ts init). */
export const startBackupSchedule = (): void => {
	if (scheduled) return;
	scheduled = true;
	const tick = async () => {
		const run = await runBackup();
		(run.ok ? console.info : console.error)(`Nightly backup: ${run.message}`);
		setTimeout(tick, msUntilNextRun()).unref();
	};
	setTimeout(tick, msUntilNextRun()).unref();
};
