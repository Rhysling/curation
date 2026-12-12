<script lang="ts">
	import * as api from '#lib/admin/api.ts';
	import type { BackupFile } from '#lib/admin/types.ts';

	let files: BackupFile[] = $state([]);
	let loadError = $state('');
	let isBusy = $state(false);

	api.getBackups().then(
		(list) => (files = list),
		(e: Error) => (loadError = e.message)
	);

	const run = async (fn: () => Promise<BackupFile[]>) => {
		isBusy = true;
		const res = await api.tryAdmin(fn);
		isBusy = false;
		if (res) files = res.value;
	};

	let offsite: api.OffsiteInfo | null = $state(null);
	const loadOffsite = () =>
		api.getOffsite().then(
			(o) => (offsite = o),
			() => {}
		);
	loadOffsite();

	const runNow = async () => {
		isBusy = true;
		const res = await api.tryAdmin(api.runBackupNow);
		isBusy = false;
		if (res && !res.value.ok) alert(`Backup failed: ${res.value.message}`);
		const list = await api.tryAdmin(api.getBackups);
		if (list) files = list.value;
		await loadOffsite();
	};

	const restorePics = async () => {
		isBusy = true;
		const res = await api.tryAdmin(api.restoreMissingPics);
		isBusy = false;
		if (res) alert(`Restored ${res.value.restored} picture(s) from R2.`);
	};

	const fmtWhen = (iso: string) => new Date(iso).toLocaleString();

	const fmtSize = (bytes: number) =>
		bytes < 1024 * 1024 ? `${Math.ceil(bytes / 1024)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
</script>

<div class="list" data-testid="backup-list">
	<div class="list-title">Database Backup List</div>
	<div></div>
	<div></div>
	<div></div>
	<div></div>
	{#if loadError}
		<div class="error">{loadError}</div>
		<div></div>
		<div></div>
		<div></div>
		<div></div>
	{/if}
	{#each files as f (f.name)}
		<div class:live={f.isLive}>{f.name}{f.isLive ? ' (live)' : ''}</div>
		<div class="size">{fmtSize(f.size)}</div>
		<div><a href={api.backupDownloadUrl(f.name)} download={f.name}>Download</a></div>
		<div>
			{#if !f.isLive}
				<button
					class="link"
					disabled={isBusy}
					onclick={() => {
						if (confirm(`Restore ${f.name}? The live database is backed up first.`))
							run(() => api.restoreBackup(f.name));
					}}>Restore</button
				>
			{/if}
		</div>
		<div>
			{#if !f.isLive}
				<button
					class="link"
					disabled={isBusy}
					onclick={() => {
						if (confirm(`Delete ${f.name}?`)) run(() => api.deleteBackup(f.name));
					}}>Delete</button
				>
			{/if}
		</div>
	{/each}
	<div>
		<button class="backup" disabled={isBusy} onclick={() => run(api.backupNow)}>Backup Db</button>
	</div>
</div>

<div class="list offsite" data-testid="offsite">
	<div class="list-title">Nightly &amp; off-site backups</div>
	<div class="status">
		{#if offsite?.lastRun}
			Last run {fmtWhen(offsite.lastRun.at)}:
			<span class:ok={offsite.lastRun.ok} class:failed={!offsite.lastRun.ok}>{offsite.lastRun.message}</span>
		{:else}
			No nightly backup has run yet.
		{/if}
		{#if offsite && !offsite.configured}
			<br />Off-site copies are off: R2 is not configured.
		{/if}
		{#if offsite?.error}
			<br /><span class="failed">R2: {offsite.error}</span>
		{/if}
	</div>
	{#if offsite?.backups.length}
		<div class="remote">
			{#each offsite.backups as f (f.name)}
				<div>{f.name}</div>
				<div class="size">{fmtSize(f.size)}</div>
				<div><a href={api.offsiteDownloadUrl(f.name)} download={f.name}>Download</a></div>
				<div>
					<button
						class="link"
						disabled={isBusy}
						onclick={() => {
							if (confirm(`Restore ${f.name} from R2? The live database is backed up first.`))
								run(() => api.restoreOffsiteBackup(f.name));
						}}>Restore</button
					>
				</div>
			{/each}
		</div>
	{/if}
	<div class="actions">
		<button disabled={isBusy} onclick={runNow}>Run Backup Now</button>
		{#if offsite?.configured}
			<button disabled={isBusy} class="secondary" onclick={restorePics}>Restore Missing Pictures</button>
		{/if}
	</div>
</div>

<style>
	.list {
		display: grid;
		grid-template-columns: 1fr auto auto auto auto;
		align-items: baseline;
		max-width: 600px;
		margin: 1rem auto;
		border: 1px solid var(--main-color);
		border-radius: 0.5rem;
		font-size: 0.8rem;

		> div {
			margin: 0 0.75rem;
		}

		.list-title,
		.live {
			font-weight: bold;
		}

		.size {
			text-align: right;
		}

		.error {
			color: var(--color-error-text);
		}

		.backup {
			margin: 1rem 0;
		}
	}

	.offsite {
		display: block;
		padding: 0 0.75rem;

		.status {
			margin: 0.25rem 0;
			line-height: 1.4;

			.ok {
				color: var(--color-success-text);
			}

			.failed {
				color: var(--color-error-text);
			}
		}

		.remote {
			display: grid;
			grid-template-columns: 1fr auto auto auto;
			gap: 0 0.75rem;
			margin: 0.5rem 0;
		}

		.actions button {
			margin: 0.75rem 0.75rem 0.75rem 0;
		}
	}

	button.link {
		all: unset;
		color: var(--main-color);
		cursor: pointer;

		&:hover {
			color: var(--main-darker);
			text-decoration: underline;
		}

		&:focus-visible {
			outline: 2px solid var(--main-color);
		}

		&:disabled {
			color: var(--disabled-text);
			cursor: default;
			text-decoration: none;
		}
	}
</style>
