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
