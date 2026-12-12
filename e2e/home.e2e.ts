import { expect, test } from '@playwright/test';

test('home page shows the logo, menu and footer', async ({ page }) => {
	await page.goto('/');
	await expect(page).toHaveTitle('Polson-Home');
	await expect(page.getByAltText('Polson Company')).toBeVisible();
	await expect(page.getByRole('link', { name: 'Curation' })).toHaveAttribute('href', '/curation');
	await expect(page.getByRole('link', { name: 'RSS' })).toHaveAttribute('href', '/api/pictures/Rss');
});

test('unknown page shows a 404 with a way home', async ({ page }) => {
	const res = await page.goto('/no-such-page');
	expect(res?.status()).toBe(404);
	await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Home' })).toBeVisible();
});

test('health check answers ok', async ({ request }) => {
	const res = await request.get('/healthz');
	expect(res.ok()).toBe(true);
	expect(await res.text()).toBe('ok');
});

test('static files from the old site are still served', async ({ request }) => {
	for (const url of ['/favicon.ico', '/twitfeeder-home.html', '/assets/img/PolsonLogo_900x400.png']) {
		const res = await request.get(url);
		expect(res.ok(), url).toBe(true);
	}
});
