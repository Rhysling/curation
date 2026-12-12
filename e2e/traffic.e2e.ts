import { expect, test, type APIRequestContext, type Browser, type Page } from '@playwright/test';
import { open, signInQuietly } from './helpers.ts';
import { testUsers } from './test-data.ts';

/*
	Traffic collection and reports. Other tests send no beacons (the tracker skips automated
	browsers), so the counts here come only from this file; its tests run in order.
*/

const CHROME_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';
const FIREFOX_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0';
const HOUR = 3_600_000;

type Row = { key: string; visitors: number; pageviews: number };

const range = () => ({ from: String(Date.now() - HOUR), to: String(Date.now() + HOUR), tzOffsetMin: '0' });
const breakdown = async (req: APIRequestContext, dimension: string): Promise<Row[]> => {
	const res = await req.get('/api/admin/traffic/breakdown?' + new URLSearchParams({ ...range(), dimension }));
	expect(res.status()).toBe(200);
	return res.json();
};
const keys = async (req: APIRequestContext, dimension: string) => (await breakdown(req, dimension)).map((r) => r.key);

/** A visitor's browser that sends beacons: navigator.webdriver hidden, as for a real visitor. */
const visitorPage = async (browser: Browser, baseURL: string | undefined) => {
	const context = await browser.newContext({ baseURL, userAgent: CHROME_UA });
	await context.addInitScript(() => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false }));
	return context.newPage();
};

const asAdmin = (page: Page) => signInQuietly(page, testUsers.admin.email, testUsers.admin.pw);

test.describe.configure({ mode: 'serial' });

test('collect answers 204 to anything, stores only valid pageviews, at the old URL in any casing', async ({ page, baseURL }) => {
	// Firefox, so these API calls are another visitor than the browser tests below (same IP).
	const post = (path: string, data: string, ua = FIREFOX_UA) =>
		page.request.post(path, { data, headers: { 'content-type': 'text/plain', 'user-agent': ua, origin: baseURL! } });
	const pv = (pvId: string, path: string) => JSON.stringify({ type: 'pageview', v: 1, pvId, path, page: 'X', sw: 1280 });

	expect((await post('/api/Traffic/Collect', pv('api-1', '/e2e-api'))).status()).toBe(204);
	expect((await post('/api/traffic/collect', pv('api-2', '/e2e-api'))).status()).toBe(204);
	expect((await post('/api/Traffic/Collect', pv('bot-1', '/e2e-bot'), 'Googlebot/2.1')).status()).toBe(204);
	expect((await post('/api/Traffic/Collect', '{oops')).status()).toBe(204);
	expect((await post('/api/Traffic/Collect', 'x'.repeat(5000))).status()).toBe(204);
	expect((await post('/api/Traffic/Collect', JSON.stringify({ type: 'leave', pvId: 'api-1', durationMs: 4000 }))).status()).toBe(204);

	await asAdmin(page);
	const pages = await breakdown(page.request, 'page');
	expect(pages.find((r) => r.key === '/e2e-api')).toEqual({ key: '/e2e-api', visitors: 1, pageviews: 2 });
	expect(pages.some((r) => r.key === '/e2e-bot')).toBe(false);
	expect(await keys(page.request, 'browser')).toEqual(['Firefox']);
});

test("a visitor's browser sends a pageview per navigation, not per carousel move", async ({ browser, baseURL, page }) => {
	await asAdmin(page);
	const visitor = await visitorPage(browser, baseURL);
	await open(visitor, '/curation?p=cuisine&utm_source=e2e-news');
	await expect.poll(() => new URL(visitor.url()).searchParams.get('p')).toBe('cuisine');
	await visitor.getByRole('button', { name: 'Next', exact: true }).first().click(); // shallow URL update only
	await expect.poll(() => new URL(visitor.url()).searchParams.get('p')).toBe('cuisine-popularity');
	await visitor.getByRole('link', { name: 'Enlarge' }).click(); // a real navigation: leave + pageview
	await expect(visitor).toHaveURL(/\/picture\?p=cuisine-popularity/);
	// Beacons are fire-and-forget: wait for them to land before closing the visitor's browser.
	await expect.poll(() => keys(page.request, 'picture')).toEqual(expect.arrayContaining(['cuisine', 'cuisine-popularity']));
	await visitor.context().close();

	const pages = await breakdown(page.request, 'page');
	expect(pages.find((r) => r.key === '/curation')?.pageviews).toBe(1);
	expect(pages.find((r) => r.key === '/picture')?.pageviews).toBe(1);
	expect(await keys(page.request, 'utmSource')).toEqual(['e2e-news']); // first pageview only
	expect(await keys(page.request, 'entry')).toContain('/curation');
});

test('admins are not counted', async ({ browser, baseURL, page }) => {
	const adminBrowser = await visitorPage(browser, baseURL);
	await signInQuietly(adminBrowser, testUsers.admin.email, testUsers.admin.pw);
	await open(adminBrowser, '/curation?p=alpha-beta');
	await open(adminBrowser, '/picture?p=alpha-beta');
	await adminBrowser.context().close();

	await asAdmin(page);
	expect(await keys(page.request, 'picture')).not.toContain('alpha-beta');
});

test('report endpoints are admin-only and validate their parameters', async ({ page, request }) => {
	expect((await request.get('/api/admin/traffic/realtime')).status()).toBe(403);

	await asAdmin(page);
	const get = (path: string, q: Record<string, string>) => page.request.get(`/api/admin/traffic/${path}?${new URLSearchParams(q)}`);
	expect((await get('summary', { from: '10', to: '5' })).status()).toBe(400);
	expect((await get('breakdown', { ...range(), dimension: 'Path; --' })).status()).toBe(400);
	expect((await get('timeseries', { ...range(), interval: 'week' })).status()).toBe(400);
	expect((await get('timeseries', { from: '0', to: String(2000 * HOUR), interval: 'hour' })).status()).toBe(400);

	const summary = await (await get('summary', range())).json();
	expect(summary.current.pageviews).toBeGreaterThanOrEqual(4);
	expect((await (await page.request.get('/api/admin/traffic/realtime')).json()).visitors).toBeGreaterThanOrEqual(1);
});

test('the Traffic page shows the numbers and keeps tab and range in the URL', async ({ page }) => {
	await asAdmin(page);
	await open(page, '/traffic');
	await expect(page.getByRole('heading', { name: 'Traffic' })).toBeVisible();
	await expect(page.getByTestId('live-visitors')).not.toHaveText('–');
	await expect(page.getByRole('img', { name: 'Visitors and Pageviews over time' })).toBeVisible();

	await page.getByLabel('Range').selectOption('7d');
	await expect(page).toHaveURL('/traffic?range=7d');
	await page.getByRole('tab', { name: 'Content' }).click();
	await expect(page).toHaveURL('/traffic?range=7d&tab=content');
	await expect(page.getByRole('region', { name: 'Top pages' }).getByText('/e2e-api')).toBeVisible();
	await page.getByRole('tab', { name: 'Sources' }).click();
	await expect(page.getByText('Direct / none')).toBeVisible();
});
