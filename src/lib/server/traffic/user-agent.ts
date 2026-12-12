import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { parse } from 'yaml';

/*
	User-Agent helpers for traffic collection. Browser and OS families come from uap-core's
	regexes.yaml, the same list the old .NET back end used (UAParser), so names such as
	"Chrome Mobile" or "Mac OS X" stay comparable across the migration.
	The UA string is only used in memory; it is never stored.
*/

const BOT = /bot|crawl|spider|slurp|headless|lighthouse|preview|curl|wget|python|httpclient|okhttp/i;

/** Empty or automated User-Agents aren't counted. */
export const isBot = (ua: string): boolean => !ua.trim() || BOT.test(ua);

export const deviceType = (ua: string): 'tablet' | 'mobile' | 'desktop' => {
	if (/iPad|Tablet/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua))) return 'tablet';
	if (/Mobi|iPhone|Android/i.test(ua)) return 'mobile';
	return 'desktop';
};

type RawParser = { regex: string; regex_flag?: string; family_replacement?: string; os_replacement?: string };
type Parser = { re: RegExp; replacement?: string };

let parsers: { ua: Parser[]; os: Parser[] } | undefined;

const load = () => {
	const file = createRequire(import.meta.url).resolve('uap-core/regexes.yaml');
	const y = parse(readFileSync(file, 'utf8')) as { user_agent_parsers: RawParser[]; os_parsers: RawParser[] };
	const compile = (list: RawParser[], key: 'family_replacement' | 'os_replacement'): Parser[] =>
		list.map((p) => ({ re: new RegExp(p.regex, p.regex_flag ?? ''), replacement: p[key] }));
	return { ua: compile(y.user_agent_parsers, 'family_replacement'), os: compile(y.os_parsers, 'os_replacement') };
};

/** First matching parser's family: the replacement with $1 filled in, or the first group. "Other" if none match. */
const family = (list: Parser[], ua: string): string => {
	for (const { re, replacement } of list) {
		const m = re.exec(ua);
		if (!m) continue;
		const f = replacement ? replacement.replace('$1', m[1] ?? '') : m[1];
		return f?.trim() || 'Other';
	}
	return 'Other';
};

/** Browser and OS families, as UAParser (uap-core) names them. */
export const parseUserAgent = (ua: string): { browser: string; os: string } => {
	parsers ??= load();
	return { browser: family(parsers.ua, ua), os: family(parsers.os, ua) };
};
