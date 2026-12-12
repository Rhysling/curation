import { expect, test, type Page } from '@playwright/test';
import sharp from 'sharp';

const infoBar = (page: Page) => page.locator('.info-bar');
const slug = (page: Page) => new URL(page.url()).searchParams.get('p');

/** goto, then wait for hydration (clicks before it are lost). */
const open = async (page: Page, url: string) => {
	await page.goto(url);
	await page.locator('html[data-hydrated]').waitFor({ state: 'attached' });
};

test.describe('curation page', () => {
	test('opens on the first picture in curation order and records it in the URL', async ({ page }) => {
		await open(page, '/curation');
		await expect(infoBar(page)).toContainText('cuisine: food');
		await expect.poll(() => slug(page)).toBe('cuisine');
		await expect(page).toHaveTitle('Polson-Curation');
	});

	test('hides deleted pictures and pictures whose file is missing', async ({ page }) => {
		await open(page, '/curation');
		await expect.poll(() => slug(page)).toBe('cuisine'); // hydrated
		const seen = ['cuisine'];
		const next = page.getByRole('button', { name: 'Next', exact: true }).first();
		while (await next.isEnabled()) {
			await next.click();
			await expect.poll(() => slug(page)).not.toBe(seen.at(-1));
			seen.push(slug(page) ?? '');
		}
		expect(seen).toEqual(['cuisine', 'cuisine-popularity', 'alpha-beta', 'zebra']);
	});

	test('a shared ?p= link renders that picture on the server, with Open Graph tags', async ({ page, request }) => {
		const html = await (await request.get('/curation?p=zebra')).text();
		expect(html).toContain('zebra: animals');
		expect(html).toContain('<meta property="og:title" content="Zebra Stripes"');
		expect(html).toMatch(/<meta property="og:image" content="http:\/\/localhost:\d+\/pics\/zebra\.png"/);

		await open(page, '/curation?p=zebra');
		await expect(infoBar(page)).toContainText('zebra: animals');
	});

	test('next, previous and arrow keys move between pictures', async ({ page }) => {
		await open(page, '/curation');
		await page.getByRole('button', { name: 'Next', exact: true }).first().click();
		await expect.poll(() => slug(page)).toBe('cuisine-popularity');
		await page.keyboard.press('ArrowRight');
		await expect.poll(() => slug(page)).toBe('alpha-beta');
		await page.getByRole('button', { name: 'Previous', exact: true }).first().click();
		await expect.poll(() => slug(page)).toBe('cuisine-popularity');
	});

	test('swiping moves to the next picture, a plain click does not', async ({ page }) => {
		await open(page, '/curation');
		const box = (await page.locator('.c2-stage').boundingBox())!;
		const y = box.y + box.height / 2;
		await page.mouse.move(box.x + box.width * 0.75, y);
		await page.mouse.down();
		await page.mouse.move(box.x + box.width * 0.25, y, { steps: 5 });
		await page.mouse.up();
		await expect.poll(() => slug(page)).toBe('cuisine-popularity');

		await page.mouse.click(box.x + 10, box.y + box.height - 10);
		await page.waitForTimeout(400);
		expect(slug(page)).toBe('cuisine-popularity');
	});

	test('keyword search suggests, filters, and clears back to the same picture', async ({ page }) => {
		await open(page, '/curation?p=alpha-beta');
		await page.getByRole('button', { name: 'Keyword Search' }).click();
		await page.getByRole('combobox').fill('ANIM');
		await expect(page.getByRole('option')).toHaveText(['animals']);
		await page.keyboard.press('ArrowDown');
		await page.keyboard.press('Enter');

		await expect(page.getByText('Keyword: animals')).toBeVisible();
		await expect.poll(() => new URL(page.url()).searchParams.get('kw')).toBe('animals');
		await expect(infoBar(page)).toContainText('zebra');

		await page.getByRole('link', { name: 'Clear Keyword' }).click();
		await expect.poll(() => new URL(page.url()).searchParams.get('kw')).toBeNull();
		await expect(infoBar(page)).toContainText('zebra');
	});

	test('a keyword with no matches says so', async ({ page }) => {
		await open(page, '/curation?kw=nothing-matches');
		await expect(page.getByText('No pictures match "nothing-matches".')).toBeVisible();
	});

	test('newest-first is remembered across visits', async ({ page }) => {
		await open(page, '/curation');
		await page.getByRole('link', { name: 'Show Newest First' }).click();
		await expect.poll(() => slug(page)).toBe('zebra');
		await expect.poll(() => new URL(page.url()).searchParams.get('newest')).toBe('true');

		await open(page, '/curation');
		await expect(page.getByText('Displayed Newest First')).toBeVisible();
		await expect(infoBar(page)).toContainText('zebra');

		await page.getByRole('link', { name: 'Show in Curation Order' }).click();
		await expect.poll(() => slug(page)).toBe('cuisine');
	});

	test('the old SPA localStorage setting is carried over once', async ({ page }) => {
		await page.addInitScript(() => {
			if (!sessionStorage.getItem('seeded')) {
				localStorage.setItem('userSettings', JSON.stringify({ isNewestFirst: true }));
				sessionStorage.setItem('seeded', '1');
			}
		});
		await open(page, '/curation');
		await expect(page.getByText('Displayed Newest First')).toBeVisible();
		expect(await page.evaluate(() => localStorage.getItem('userSettings'))).toBeNull();
	});

	test('clicking the picture opens the original in a modal', async ({ page }) => {
		await open(page, '/curation?p=cuisine');
		await page.locator('.enlarge-img').click();
		const dialog = page.getByRole('dialog', { name: 'Enlarged picture' });
		await expect(dialog.locator('img')).toHaveAttribute('src', '/pics/cuisine.png');
		await page.keyboard.press('Escape');
		await expect(dialog).toBeHidden();
	});

	test('Back from the picture page returns to the same picture and keyword', async ({ page }) => {
		await open(page, '/curation?kw=charts');
		await expect(infoBar(page)).toContainText('cuisine-popularity');
		await page.getByRole('link', { name: 'Enlarge' }).click();
		await expect(page).toHaveURL(/\/picture\?p=cuisine-popularity$/);
		await page.goBack();
		await expect(infoBar(page)).toContainText('cuisine-popularity');
		await expect(page.getByText('Keyword: charts')).toBeVisible();
	});
});

test.describe('picture page', () => {
	test('shows the picture with title, description and Open Graph tags', async ({ page }) => {
		await open(page, '/picture?p=cuisine-popularity');
		await expect(page).toHaveTitle('Polson-Popular Dishes');
		await expect(page.getByRole('heading', { name: 'Popular Dishes' })).toBeVisible();
		await expect(page.getByText('A chart & more')).toBeVisible();
		await expect(page.locator('meta[property="og:description"]')).toHaveAttribute('content', 'A chart & more');
		await expect(page.getByRole('link', { name: 'Go to Curation' })).toHaveAttribute(
			'href',
			'/curation?p=cuisine-popularity'
		);
	});

	test('matches slugs exactly, never by prefix', async ({ page }) => {
		await open(page, '/picture?p=cuisine');
		await expect(page).toHaveTitle('Polson-Plain Cuisine');
		expect((await page.request.get('/picture?p=cuisi')).status()).toBe(404);
	});

	test('deleted and unknown pictures are 404', async ({ request }) => {
		expect((await request.get('/picture?p=gone')).status()).toBe(404);
		expect((await request.get('/picture?p=nope')).status()).toBe(404);
		expect((await request.get('/picture')).status()).toBe(404);
	});

	test('zoom opens the original and closes with Escape', async ({ page }) => {
		await open(page, '/picture?p=cuisine');
		await page.getByTitle('Click to enlarge').click();
		const zoom = page.getByRole('dialog', { name: 'Zoomed picture' });
		await expect(zoom.locator('img')).toHaveAttribute('src', '/pics/cuisine.png');
		await zoom.getByRole('button', { name: 'Enlarge' }).click();
		await expect(zoom.getByRole('button', { name: 'Shrink' })).toBeEnabled();
		await page.keyboard.press('Escape');
		await expect(zoom).toBeHidden();
	});
});

test.describe('images', () => {
	test('serves originals with validators and answers 304 when unchanged', async ({ request }) => {
		const res = await request.get('/pics/cuisine.png');
		expect(res.status()).toBe(200);
		expect(res.headers()['content-type']).toBe('image/png');
		const etag = res.headers()['etag'];
		expect(etag).toBeTruthy();
		expect((await request.get('/pics/cuisine.png', { headers: { 'if-none-match': etag } })).status()).toBe(304);
	});

	test('makes WebP thumbnails at the requested width, never enlarging', async ({ request }) => {
		const big = await request.get('/thumbs/480/cuisine.png.webp');
		expect(big.headers()['content-type']).toBe('image/webp');
		expect((await sharp(await big.body()).metadata()).width).toBe(480);

		const small = await request.get('/thumbs/1200/alpha-beta.jpg.webp');
		expect((await sharp(await small.body()).metadata()).width).toBe(300);
	});

	test('refuses bad names, widths and path tricks', async ({ request }) => {
		for (const url of [
			'/pics/nope.png',
			'/pics/..%2Fcuration.db',
			'/pics/curation.db',
			'/thumbs/333/cuisine.png.webp',
			'/thumbs/480/cuisine.png',
			'/thumbs/480/..%2F..%2Fcuration.db.webp'
		])
			expect((await request.get(url)).status(), url).toBe(404);
	});
});

test.describe('RSS', () => {
	test('lists non-deleted IsRss pictures newest first, at the old URL in any casing', async ({ request }) => {
		for (const path of ['/api/pictures/Rss', '/api/Pictures/Rss', '/api/pictures/rss']) {
			const res = await request.get(path);
			expect(res.status(), path).toBe(200);
			expect(res.headers()['content-type']).toContain('application/rss+xml');
		}
		const xml = await (await request.get('/api/Pictures/Rss')).text();
		const titles = [...xml.matchAll(/<item><title>([^<]*)<\/title>/g)].map((m) => m[1]);
		expect(titles).toEqual(['Zebra Stripes', 'Popular Dishes', 'Plain Cuisine']);
		expect(xml).toMatch(/<guid isPermaLink="true">http:\/\/localhost:\d+\/curation\?p=zebra<\/guid>/);
		expect(xml).toContain('<p>A chart &amp; more</p>');
	});
});
