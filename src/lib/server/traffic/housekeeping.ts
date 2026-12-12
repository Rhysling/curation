import { getTrafficDb, type TrafficDb } from './db.ts';

/*
	Deletes old salts (so old visitor hashes can't be linked or reversed) and events past the
	retention period (13 months, for year-over-year comparisons). Started from hooks.server.ts:
	shortly after startup, then every 24 hours. Never throws.
*/

export const RETENTION_DAYS = 400;
const DAY_MS = 86_400_000;

export const runHousekeeping = (now = Date.now(), db: TrafficDb = getTrafficDb()) => {
	const today = new Date(now).toISOString().slice(0, 10);
	const salts = db.prepare('DELETE FROM Salts WHERE Day < ?').run(today).changes;
	const events = db.prepare('DELETE FROM Events WHERE Ts < ?').run(now - RETENTION_DAYS * DAY_MS).changes;
	db.pragma('optimize');
	return { salts, events };
};

let started = false;

export const startHousekeeping = (): void => {
	if (started) return;
	started = true;
	const run = () => {
		try {
			const { salts, events } = runHousekeeping();
			console.info(`Traffic housekeeping: deleted ${salts} salts, ${events} events`);
		} catch (e) {
			console.error('Traffic housekeeping failed', e);
		}
	};
	setTimeout(() => {
		run();
		setInterval(run, DAY_MS).unref();
	}, 30_000).unref();
};
