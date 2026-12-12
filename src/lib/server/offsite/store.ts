import { AwsClient } from 'aws4fetch';

/*
	The few object-store operations the off-site backup needs, over Cloudflare R2's S3 API
	(signed with aws4fetch). memoryStore() stands in for R2 in tests.
*/

export type StoredObject = { key: string; size: number; lastModified: Date };

export interface ObjectStore {
	put(key: string, body: Uint8Array, contentType?: string): Promise<void>;
	/** null when the object doesn't exist. */
	get(key: string): Promise<Uint8Array | null>;
	list(prefix: string): Promise<StoredObject[]>;
	delete(key: string): Promise<void>;
}

export type R2Config = { accountId: string; accessKeyId: string; secretAccessKey: string; bucket: string };

const encodeKey = (key: string) => key.split('/').map(encodeURIComponent).join('/');

const xmlUnescape = (s: string) =>
	s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');

const tag = (xml: string, name: string) => xml.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`))?.[1];

/** Parses one ListObjectsV2 page. */
export const parseListPage = (xml: string): { objects: StoredObject[]; next?: string } => {
	const objects = [...xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)].map(([, c]) => ({
		key: xmlUnescape(tag(c, 'Key') ?? ''),
		size: Number(tag(c, 'Size') ?? 0),
		lastModified: new Date(tag(c, 'LastModified') ?? 0)
	}));
	const truncated = tag(xml, 'IsTruncated') === 'true';
	const token = tag(xml, 'NextContinuationToken');
	return { objects, next: truncated && token ? xmlUnescape(token) : undefined };
};

export const r2Store = (cfg: R2Config): ObjectStore => {
	const aws = new AwsClient({
		accessKeyId: cfg.accessKeyId,
		secretAccessKey: cfg.secretAccessKey,
		service: 's3',
		region: 'auto'
	});
	const base = `https://${cfg.accountId}.r2.cloudflarestorage.com/${cfg.bucket}`;

	const call = async (url: string, init: RequestInit = {}, okStatuses = [200]) => {
		const res = await aws.fetch(url, init);
		if (!okStatuses.includes(res.status)) {
			const detail = tag(await res.text().catch(() => ''), 'Code') ?? res.statusText;
			throw new Error(`R2 ${init.method ?? 'GET'} failed: ${res.status} ${detail}`);
		}
		return res;
	};

	return {
		async put(key, body, contentType = 'application/octet-stream') {
			await call(`${base}/${encodeKey(key)}`, {
				method: 'PUT',
				body: new Uint8Array(body),
				headers: { 'content-type': contentType }
			});
		},
		async get(key) {
			const res = await call(`${base}/${encodeKey(key)}`, {}, [200, 404]);
			return res.status === 404 ? null : new Uint8Array(await res.arrayBuffer());
		},
		async list(prefix) {
			const all: StoredObject[] = [];
			let token: string | undefined;
			do {
				const q = new URLSearchParams({ 'list-type': '2', prefix });
				if (token) q.set('continuation-token', token);
				const page = parseListPage(await (await call(`${base}?${q}`)).text());
				all.push(...page.objects);
				token = page.next;
			} while (token);
			return all;
		},
		async delete(key) {
			await call(`${base}/${encodeKey(key)}`, { method: 'DELETE' }, [200, 204, 404]);
		}
	};
};

/** In-memory store for tests. `now` stamps lastModified. */
export const memoryStore = (now: () => Date = () => new Date()) => {
	const objects = new Map<string, { body: Uint8Array; lastModified: Date }>();
	const store: ObjectStore & { objects: typeof objects } = {
		objects,
		async put(key, body) {
			objects.set(key, { body: new Uint8Array(body), lastModified: now() });
		},
		async get(key) {
			return objects.get(key)?.body ?? null;
		},
		async list(prefix) {
			return [...objects]
				.filter(([k]) => k.startsWith(prefix))
				.sort(([a], [b]) => a.localeCompare(b))
				.map(([key, o]) => ({ key, size: o.body.length, lastModified: o.lastModified }));
		},
		async delete(key) {
			objects.delete(key);
		}
	};
	return store;
};
