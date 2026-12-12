import type {
	TrafficBreakdownRow,
	TrafficDimension,
	TrafficInterval,
	TrafficPoint,
	TrafficRange,
	TrafficRealtime,
	TrafficSummary
} from '#lib/traffic/types.ts';
import type { AdminPicture, AdminUser, AuditList, BackupFile } from './types.ts';

/*
	Browser calls to the admin API (src/routes/(admin)/api/admin/). Each throws an Error whose
	message is fit to show the admin: the server's 400 message, or a generic one.
*/

const BASE = '/api/admin';

const request = async <T>(method: string, path: string, body?: unknown): Promise<T> => {
	const init: RequestInit = { method };
	if (body instanceof FormData) init.body = body;
	else if (body !== undefined) {
		init.body = JSON.stringify(body);
		init.headers = { 'content-type': 'application/json' };
	}

	let res: Response;
	try {
		res = await fetch(BASE + path, init);
	} catch {
		throw new Error('Could not reach the server. Please try again.');
	}
	if (res.status === 204) return undefined as T;
	if (res.ok) return (await res.json()) as T;

	const message = await res
		.json()
		.then((b: { message?: unknown }) => (typeof b.message === 'string' ? b.message : ''))
		.catch(() => '');
	if (message) throw new Error(message);
	if (res.status === 403) throw new Error('You need to be signed in as an admin. Try signing in again.');
	throw new Error(`The request failed (${res.status}). Please try again.`);
};

// ---- Pictures ----

export const getPictures = () => request<AdminPicture[]>('GET', '/pictures');
export const getPicture = (id: number) => request<AdminPicture>('GET', `/pictures/${id}`);
export const savePicture = (p: AdminPicture) => request<AdminPicture>('POST', '/pictures', p);
export const destroyPicture = (id: number) => request<void>('DELETE', `/pictures/${id}`);

/** The file's own name (sanitized by the server) becomes the picture's file name. */
export const uploadPicture = (p: AdminPicture, file: File) => {
	const form = new FormData();
	form.append('file', file);
	form.append('picture', JSON.stringify(p));
	return request<AdminPicture>('POST', '/pictures/upload', form);
};

export const auditPictures = () => request<AuditList>('GET', '/pictures/audit');
export const cleanPictures = () => request<AdminPicture[]>('POST', '/pictures/clean');
export const resequencePictures = () => request<AdminPicture[]>('POST', '/pictures/resequence');
export const removeMissingPictures = () => request<AdminPicture[]>('POST', '/pictures/remove-missing');

// ---- Users ----

export const getUsers = () => request<AdminUser[]>('GET', '/users');
export const saveUser = (u: AdminUser) => request<AdminUser>('POST', '/users', u);
export const destroyUser = (id: number) => request<void>('DELETE', `/users/${id}`);
export const setPassword = (id: number, pw: string) => request<AdminUser>('POST', `/users/${id}/password`, { pw });

// ---- Database backups ----

export const getBackups = () => request<BackupFile[]>('GET', '/backups');
export const backupNow = () => request<BackupFile[]>('POST', '/backups');
export const restoreBackup = (name: string) =>
	request<BackupFile[]>('POST', `/backups/${encodeURIComponent(name)}/restore`);
export const deleteBackup = (name: string) => request<BackupFile[]>('DELETE', `/backups/${encodeURIComponent(name)}`);
export const backupDownloadUrl = (name: string) => `${BASE}/backups/${encodeURIComponent(name)}/download`;

// ---- Nightly / off-site backups ----

export type BackupRun = {
	at: string;
	ok: boolean;
	offsite: boolean;
	message: string;
};
export type OffsiteInfo = {
	configured: boolean;
	lastRun: BackupRun | null;
	backups: { name: string; size: number }[];
	error: string;
};

export const getOffsite = () => request<OffsiteInfo>('GET', '/offsite');
export const runBackupNow = () => request<BackupRun>('POST', '/offsite/run');
export const restoreOffsiteBackup = (name: string) =>
	request<BackupFile[]>('POST', `/offsite/${encodeURIComponent(name)}/restore`);
export const restoreMissingPics = () => request<{ restored: number }>('POST', '/offsite/restore-pics');
export const offsiteDownloadUrl = (name: string) => `${BASE}/offsite/${encodeURIComponent(name)}/download`;

// ---- Traffic reports ----

const rangeQuery = (r: TrafficRange, extra: Record<string, string> = {}) =>
	new URLSearchParams({ from: String(r.from), to: String(r.to), tzOffsetMin: String(r.tzOffsetMin), ...extra });

export const getTrafficSummary = (r: TrafficRange) => request<TrafficSummary>('GET', `/traffic/summary?${rangeQuery(r)}`);
export const getTrafficTimeSeries = (r: TrafficRange, interval: TrafficInterval) =>
	request<TrafficPoint[]>('GET', `/traffic/timeseries?${rangeQuery(r, { interval })}`);
export const getTrafficBreakdown = (r: TrafficRange, dimension: TrafficDimension, limit = 50) =>
	request<TrafficBreakdownRow[]>('GET', `/traffic/breakdown?${rangeQuery(r, { dimension, limit: String(limit) })}`);
export const getTrafficRealtime = () => request<TrafficRealtime>('GET', '/traffic/realtime');

/** Runs an admin call; on failure shows its message (alert) and returns undefined. */
export const tryAdmin = async <T>(fn: () => Promise<T>): Promise<{ value: T } | undefined> => {
	try {
		return { value: await fn() };
	} catch (e) {
		alert(e instanceof Error ? e.message : String(e));
		return undefined;
	}
};
