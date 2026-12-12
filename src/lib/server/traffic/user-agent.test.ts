import { describe, expect, it } from 'vitest';
import { deviceType, isBot, parseUserAgent } from './user-agent.ts';

// Families as the old back end's UAParser (uap-core) named them.
const cases: [ua: string, browser: string, os: string, device: string][] = [
	['Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36', 'Chrome', 'Windows', 'desktop'],
	['Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0', 'Firefox', 'Windows', 'desktop'],
	['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15', 'Safari', 'Mac OS X', 'desktop'],
	['Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1', 'Mobile Safari', 'iOS', 'mobile'],
	['Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36', 'Chrome Mobile', 'Android', 'mobile'],
	['Mozilla/5.0 (Linux; Android 13; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36', 'Chrome', 'Android', 'tablet'],
	['Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1', 'Mobile Safari', 'iOS', 'tablet'],
	['Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0', 'Edge', 'Windows', 'desktop'],
	['something unknown', 'Other', 'Other', 'desktop']
];

describe('user agents', () => {
	it.each(cases)('%s', (ua, browser, os, device) => {
		expect(parseUserAgent(ua)).toEqual({ browser, os });
		expect(deviceType(ua)).toBe(device);
	});

	it('spots bots and empty agents', () => {
		for (const ua of ['', ' ', 'Googlebot/2.1', 'Mozilla/5.0 HeadlessChrome/120', 'curl/8.0', 'python-requests/2', 'facebookexternalhit/1.1 Preview'])
			expect(isBot(ua), ua).toBe(true);
		expect(isBot(cases[0][0])).toBe(false);
	});
});
