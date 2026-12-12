import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import sharp from 'sharp';
import { open, signInQuietly } from './helpers.ts';
import { testUsers } from './test-data.ts';

/*
	Admin pages and API. Runs after the other tests (the "admin" project), one test at a time,
	because it changes the seeded data.
*/

type Pic = { id: number; fileName: string; title: string | null };
type User = { id: number; email: string };

const pictures = async (req: APIRequestContext) => (await (await req.get('/api/admin/pictures')).json()) as Pic[];
const users = async (req: APIRequestContext) => (await (await req.get('/api/admin/users')).json()) as User[];
const picByName = async (req: APIRequestContext, fileName: string) =>
	(await pictures(req)).find((p) => p.fileName === fileName)!;

const asAdmin = (page: Page) => signInQuietly(page, testUsers.admin.email, testUsers.admin.pw);
const png = (color: string) =>
	sharp({ create: { width: 40, height: 30, channels: 3, background: color } })
		.png()
		.toBuffer();

test.describe('access', () => {
	test('visitors and non-admins are refused', async ({ page, request }) => {
		expect((await request.get('/api/admin/pictures')).status()).toBe(403);
		expect((await request.delete('/api/admin/users/1')).status()).toBe(403);
		for (const path of ['/admin', '/admin-pics', '/curation2']) {
			await page.goto(path);
			await expect(page).toHaveURL('/');
		}

		await signInQuietly(page, testUsers.user.email, testUsers.user.pw);
		expect((await page.request.get('/api/admin/users')).status()).toBe(403);
		await page.goto('/admin');
		await expect(page).toHaveURL('/');
	});
});

test.describe('admin pictures', () => {
	test('uploads a new picture, edits it and destroys it', async ({ page }) => {
		await asAdmin(page);
		await open(page, '/admin-pics');
		await expect(page.getByRole('heading', { name: 'Admin Pictures' })).toBeVisible();

		// The "New" row: fields first, then the image (its name, made safe, becomes the file name).
		await page.getByTestId('pic-controls-0').getByRole('button', { name: 'Edit' }).click();
		await page.getByTestId('pic-info-0').getByLabel('Title').fill('Fresh Upload');
		await page.getByTestId('pic-file').setInputFiles({ name: 'fresh pic.png', mimeType: 'image/png', buffer: await png('#0a0') });

		await expect(page.getByText('fresh-pic.png')).toBeVisible();
		const added = await picByName(page.request, 'fresh-pic.png');
		expect(added.title).toBe('Fresh Upload');
		expect((await page.request.get('/pics/fresh-pic.png')).status()).toBe(200);
		await expect(page.getByTestId('pic-info-0')).toContainText('No Filename'); // New row reset

		const info = page.getByTestId(`pic-info-${added.id}`);
		const controls = page.getByTestId(`pic-controls-${added.id}`);
		await controls.getByRole('button', { name: 'Edit' }).click();
		await info.getByLabel('Title').fill('Renamed Upload');
		await info.getByLabel('Keywords').fill('Green, new ,');
		await controls.getByRole('button', { name: 'Save' }).click();
		await expect(info).toContainText('Renamed Upload');
		await expect(info).toContainText('Keywords: green,new');

		await controls.getByRole('button', { name: 'Edit' }).click();
		page.once('dialog', (d) => d.accept());
		await info.getByRole('button', { name: 'Destroy' }).click();
		await expect(info).toHaveCount(0);
		expect((await page.request.get('/pics/fresh-pic.png')).status()).toBe(404);
	});

	test('renames a file, and refuses a name another picture has', async ({ page }) => {
		await asAdmin(page);
		await open(page, '/admin-pics');
		const zebra = await picByName(page.request, 'zebra.png');
		const info = page.getByTestId(`pic-info-${zebra.id}`);
		const controls = page.getByTestId(`pic-controls-${zebra.id}`);

		await controls.getByRole('button', { name: 'Edit' }).click();
		await info.getByLabel('File name').fill('Cuisine.png');
		await info.getByLabel('File name').blur();
		await expect(info.getByRole('alert')).toContainText('already named');
		await expect(controls.getByRole('button', { name: 'Save' })).toBeDisabled();

		await info.getByLabel('File name').fill('zebra-2.png');
		await info.getByLabel('File name').blur();
		await controls.getByRole('button', { name: 'Save' }).click();
		await expect(info).toContainText('zebra-2.png');
		expect((await page.request.get('/pics/zebra-2.png')).status()).toBe(200);
		expect((await page.request.get('/pics/zebra.png')).status()).toBe(404);
	});

	test('checks for missing and orphan files, and removes missing ones', async ({ page }) => {
		await asAdmin(page);
		await open(page, '/admin-pics');
		await page.getByRole('button', { name: 'Check Pics' }).click();
		await expect(page.getByTestId('missing-count')).toHaveText('Missing=1');
		await expect(page.getByTestId('orphan-count')).toHaveText('Orphans=0');
		await expect(page.getByRole('button', { name: 'Remove Missing' })).toHaveCount(0); // only after Clean List

		await page.getByRole('button', { name: 'Clean List' }).click();
		page.once('dialog', (d) => d.accept());
		await page.getByRole('button', { name: 'Remove Missing' }).click();
		await expect(page.getByTestId('missing-count')).toHaveText('Missing=0');
		expect((await pictures(page.request)).some((p) => p.fileName === 'missing.png')).toBe(false);
	});

	test('Curation-2 links each picture to its editor', async ({ page }) => {
		await asAdmin(page);
		await open(page, '/curation2');
		const cuisine = await picByName(page.request, 'cuisine.png');
		await page.locator(`#c2id-${cuisine.id}`).getByRole('link', { name: 'Edit' }).click();
		await expect(page).toHaveURL(`/admin-pics?pid=${cuisine.id}`);
		await expect(page.getByTestId(`pic-info-${cuisine.id}`)).toBeInViewport();
	});

	test('edits the current picture from the Curation page', async ({ page }) => {
		await asAdmin(page);
		await open(page, '/curation?p=cuisine-popularity');
		await page.locator('.info-bar').getByRole('link', { name: 'Edit' }).click();
		const dialog = page.getByRole('dialog', { name: 'Edit picture' });
		await dialog.getByLabel('Title').fill('Edited In Place');
		await dialog.getByRole('button', { name: 'Save' }).click();
		await expect(dialog).toBeHidden();
		await expect(page.locator('.slide-title')).toHaveText('Edited In Place');
		expect((await picByName(page.request, 'cuisine-popularity.png')).title).toBe('Edited In Place');
	});

	test('visitors get no Edit link', async ({ page }) => {
		await open(page, '/curation');
		await expect(page.locator('.info-bar')).toBeVisible();
		await expect(page.locator('.info-bar').getByRole('link', { name: 'Edit' })).toHaveCount(0);
	});
});

test.describe('admin page', () => {
	test('adds a user and sets their password', async ({ page, request }) => {
		await asAdmin(page);
		await open(page, '/admin');
		await expect(page.getByRole('tab', { name: 'Users' })).toHaveAttribute('aria-selected', 'true');

		await page.getByTestId('user-controls-0').getByRole('button', { name: 'Edit' }).click();
		await page.getByTestId('user-0').getByLabel('Full Name').fill('New Person');
		await page.getByTestId('user-0').getByLabel('Email').fill('new.person@test.local');
		await page.getByTestId('user-controls-0').getByRole('button', { name: 'Save' }).click();

		await expect(page.getByText('new.person@test.local')).toBeVisible();
		const added = (await users(page.request)).find((u) => u.email === 'new.person@test.local')!;
		await expect(page.getByTestId(`user-${added.id}`)).toContainText('No Pw');

		await page.getByTestId(`user-controls-${added.id}`).getByRole('button', { name: 'Set Pw' }).click();
		const dialog = page.getByRole('dialog', { name: 'Set password' });
		await dialog.getByLabel('New password').fill('fresh-pw-123');
		await dialog.getByRole('button', { name: 'Save' }).click();
		await expect(dialog).toBeHidden();
		await expect(page.getByTestId(`user-${added.id}`)).not.toContainText('No Pw');

		const login = await request.post('/api/auth/login', { data: { email: 'new.person@test.local', pw: 'fresh-pw-123' } });
		expect(login.status()).toBe(200);
	});

	test("an admin can't demote or destroy themselves; a new own password keeps the session", async ({ page }) => {
		await asAdmin(page);
		await open(page, '/admin');
		const me = (await users(page.request)).find((u) => u.email === testUsers.admin.email)!;

		await page.getByTestId(`user-controls-${me.id}`).getByRole('button', { name: 'Edit' }).click();
		await expect(page.getByTestId(`user-${me.id}`).getByLabel('Is Admin')).toHaveCount(0);
		await expect(page.getByTestId(`user-${me.id}`).getByRole('button', { name: 'Destroy' })).toHaveCount(0);

		const res = await page.request.post(`/api/admin/users/${me.id}/password`, { data: { pw: testUsers.admin.pw } });
		expect(res.status()).toBe(200);
		expect((await page.request.get('/api/admin/users')).status()).toBe(200);
	});

	test('backs up, downloads, restores and deletes databases', async ({ page }) => {
		await asAdmin(page);
		await open(page, '/admin?tab=dbs');
		await expect(page.getByRole('tab', { name: 'Databases' })).toHaveAttribute('aria-selected', 'true');
		const list = page.getByTestId('backup-list');
		await expect(list).toContainText('curation.db (live)');

		await page.getByRole('button', { name: 'Backup Db' }).click();
		await expect(list).toContainText(/curation_\d{4}-\d{2}-\d{2}_/);
		const name = (await list.textContent())!.match(/curation_[\d_-]+\.db/)![0];

		const download = await page.request.get(`/api/admin/backups/${name}/download`);
		expect((await download.body()).subarray(0, 15).toString()).toBe('SQLite format 3');
		const live = await page.request.get('/api/admin/backups/curation.db/download');
		expect((await live.body()).subarray(0, 15).toString()).toBe('SQLite format 3');

		// A user added after the backup is gone once it's restored.
		const temp = await page.request.post('/api/admin/users', { data: { email: 'temp@test.local', fullName: 'Temp' } });
		expect(temp.status()).toBe(200);
		// A body-less POST needs the Origin header a browser would send (SvelteKit's CSRF check).
		const restore = await page.request.post(`/api/admin/backups/${name}/restore`, {
			headers: { origin: new URL(page.url()).origin }
		});
		expect(restore.status()).toBe(200);
		expect((await users(page.request)).some((u) => u.email === 'temp@test.local')).toBe(false);

		await page.reload();
		await page.locator('html[data-hydrated]').waitFor({ state: 'attached' });
		const backupsBefore = await list.getByRole('button', { name: 'Delete' }).count();
		expect(backupsBefore).toBeGreaterThanOrEqual(2); // the backup and restore's safety copy
		page.once('dialog', (d) => d.accept());
		await list.getByRole('button', { name: 'Delete' }).first().click();
		await expect(list.getByRole('button', { name: 'Delete' })).toHaveCount(backupsBefore - 1);
	});

	test('runs the nightly backup on demand (local only without R2)', async ({ page }) => {
		await asAdmin(page);
		await open(page, '/admin?tab=dbs');
		const offsite = page.getByTestId('offsite');
		await expect(offsite).toContainText('R2 is not configured');
		await expect(offsite.getByRole('button', { name: 'Restore Missing Pictures' })).toHaveCount(0);

		await offsite.getByRole('button', { name: 'Run Backup Now' }).click();
		await expect(offsite).toContainText(/Last run .*Backed up curation_[\d_-]+\.db, traffic_[\d_-]+\.db locally/);
		await expect(page.getByTestId('backup-list')).toContainText(/traffic_\d{4}-\d{2}-\d{2}_/);
	});

	test('keywords tab summarizes the public pictures', async ({ page }) => {
		await asAdmin(page);
		await open(page, '/admin');
		await page.getByRole('tab', { name: 'Keywords' }).click();
		await expect(page).toHaveURL('/admin?tab=keywords');
		await page.getByRole('button', { name: 'Load' }).click();
		await expect(page.getByText('food', { exact: true })).toBeVisible();
		await expect(page.getByText('deleted', { exact: true })).toHaveCount(0); // "Deleted One" is soft-deleted
	});
});
