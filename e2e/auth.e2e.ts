import { expect, test, type Page } from '@playwright/test';
import { testUsers } from './test-data.ts';

const signIn = async (page: Page, email: string, pw: string) => {
	await page.locator('html[data-hydrated]').waitFor({ state: 'attached' });
	await page.getByRole('contentinfo').getByRole('link', { name: 'Sign In' }).click();
	const dialog = page.getByRole('dialog', { name: 'Sign In' });
	await dialog.getByLabel('Email').fill(email);
	await dialog.getByLabel('Password').fill(pw);
	await dialog.getByRole('button', { name: 'Go' }).click();
	return dialog;
};

test('visitors are sent home from admin pages and refused by admin APIs', async ({ page, request }) => {
	await page.goto('/testing');
	await expect(page).toHaveURL('/');

	expect((await request.get('/api/test/admin')).status()).toBe(403);
	expect((await request.get('/api/test/secured')).status()).toBe(401);
});

test('admin signs in, sees admin menu and test values, then signs out', async ({ page }) => {
	const { admin } = testUsers;
	await page.goto('/');
	await expect(page.getByRole('link', { name: 'Admin', exact: true })).toHaveCount(0);

	const dialog = await signIn(page, admin.email.toUpperCase(), admin.pw);
	await expect(dialog).toBeHidden();
	await expect(page.getByRole('contentinfo').getByRole('link', { name: admin.fullName })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Admin', exact: true })).toBeVisible();

	const cookie = (await page.context().cookies()).find((c) => c.name === 'session');
	expect(cookie?.httpOnly).toBe(true);
	expect(cookie?.sameSite).toBe('Lax');

	await page.getByRole('link', { name: 'Testing' }).click();
	await expect(page).toHaveURL('/testing');
	await page.getByRole('button', { name: 'Go' }).first().click();
	await expect(page.getByTestId('admin-value')).toHaveText('This is an admin value.');
	await page.getByRole('button', { name: 'Go' }).nth(1).click();
	await expect(page.getByTestId('secured-value')).toHaveText('This is a secured value.');

	// Sign out: lands on /curation (as the old SPA did) and admin pages are closed again.
	await page.getByRole('contentinfo').getByRole('link', { name: admin.fullName }).click();
	await page.getByRole('dialog', { name: 'Sign Out' }).getByRole('button', { name: 'Go' }).click();
	await expect(page).toHaveURL(/\/curation(\?|$)/);
	await page.goto('/testing');
	await expect(page).toHaveURL('/');
});

test('a non-admin user can sign in but not reach admin pages', async ({ page }) => {
	const { user } = testUsers;
	await page.goto('/');
	await signIn(page, user.email, user.pw);
	await expect(page.getByRole('contentinfo').getByRole('link', { name: user.fullName })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Testing' })).toHaveCount(0);

	expect((await page.request.get('/api/test/secured')).status()).toBe(200);
	expect((await page.request.get('/api/test/admin')).status()).toBe(403);
	await page.goto('/testing');
	await expect(page).toHaveURL('/');
});

test('wrong password and disabled users are refused with the same message', async ({ page }) => {
	await page.goto('/');
	const dialog = await signIn(page, testUsers.admin.email, 'wrong-password');
	await expect(dialog.getByRole('alert')).toHaveText(/Email or password incorrect/);

	await dialog.getByLabel('Email').fill(testUsers.disabled.email);
	await dialog.getByLabel('Password').fill(testUsers.disabled.pw);
	await dialog.getByRole('button', { name: 'Go' }).click();
	await expect(dialog.getByRole('alert')).toHaveText(/Email or password incorrect/);
	expect((await page.context().cookies()).find((c) => c.name === 'session')).toBeUndefined();
});

test('a forged session cookie is ignored and cleared', async ({ page, context }) => {
	await context.addCookies([
		{ name: 'session', value: `1.9999999999.${'a'.repeat(43)}`, url: 'http://localhost:4173' }
	]);
	await page.goto('/testing');
	await expect(page).toHaveURL('/');
	expect((await context.cookies()).find((c) => c.name === 'session')).toBeUndefined();
});
