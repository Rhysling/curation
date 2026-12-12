import { expect, type Page } from '@playwright/test';

/** goto, then wait for hydration (clicks before it are lost). */
export const open = async (page: Page, url: string) => {
	await page.goto(url);
	await page.locator('html[data-hydrated]').waitFor({ state: 'attached' });
};

/** Signs in through the footer's Sign In dialog; returns the dialog. */
export const signIn = async (page: Page, email: string, pw: string) => {
	await page.locator('html[data-hydrated]').waitFor({ state: 'attached' });
	await page.getByRole('contentinfo').getByRole('link', { name: 'Sign In' }).click();
	const dialog = page.getByRole('dialog', { name: 'Sign In' });
	await dialog.getByLabel('Email').fill(email);
	await dialog.getByLabel('Password').fill(pw);
	await dialog.getByRole('button', { name: 'Go' }).click();
	return dialog;
};

/** Signs in through the API (the page's context gets the cookie). */
export const signInQuietly = async (page: Page, email: string, pw: string) => {
	const res = await page.request.post('/api/auth/login', { data: { email, pw } });
	expect(res.status()).toBe(200);
};
