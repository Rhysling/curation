<script lang="ts">
	import * as api from '#lib/admin/api.ts';
	import type { AdminPicture, AuditList } from '#lib/admin/types.ts';
	import { thumbUrl } from '#lib/pictures.ts';

	let {
		isListEditMode,
		refreshPicList
	}: {
		isListEditMode: boolean;
		refreshPicList: (pics: AdminPicture[]) => void;
	} = $props();

	let audit: AuditList | null = $state(null);
	let isBusy = $state(false);
	// Remove Missing deletes rows flagged in the DB, which only Clean List does.
	let isCleaned = $state(false);

	const run = async <T,>(fn: () => Promise<T>) => {
		isBusy = true;
		try {
			return await api.tryAdmin(fn);
		} finally {
			isBusy = false;
		}
	};

	const check = async () => {
		const res = await run(api.auditPictures);
		if (!res) return;
		audit = res.value;
		isCleaned = false;
	};

	const clean = async () => {
		const res = await run(api.cleanPictures);
		if (!res) return;
		refreshPicList(res.value);
		isCleaned = true;
		// After cleaning, missing rows are flagged and orphan files have rows (Seq 0).
		audit = {
			missing: res.value.filter((p) => p.isMissing),
			orphans: res.value.filter((p) => !p.seq).map((p) => p.fileName)
		};
	};

	const resequence = async () => {
		const res = await run(api.resequencePictures);
		if (res) refreshPicList(res.value);
	};

	const removeMissing = async () => {
		if (!audit?.missing.length) return;
		if (!confirm(`Remove ${audit.missing.length} missing picture(s) from the list? This cannot be undone.`)) return;
		const res = await run(api.removeMissingPictures);
		if (!res) return;
		refreshPicList(res.value);
		audit = { ...audit, missing: [] };
	};

	let disabled = $derived(isListEditMode || isBusy);
</script>

<div class="clean-bar">
	<div>
		<button onclick={check} {disabled}>Check Pics</button>
		<span data-testid="missing-count">Missing={audit ? audit.missing.length : '??'}</span>
		<span data-testid="orphan-count">Orphans={audit ? audit.orphans.length : '??'}</span> --
		<button onclick={clean} {disabled}>Clean List</button>
		<button onclick={resequence} {disabled}>Resequence</button>
		{#if isCleaned && audit?.missing.length}
			<button onclick={removeMissing} {disabled}>Remove Missing</button>
		{/if}
	</div>
	{#if audit?.orphans.length}
		<div>
			{#each audit.orphans as fileName (fileName)}
				<img src={thumbUrl(fileName, 480)} alt="Orphan: {fileName}" title={fileName} />
			{/each}
		</div>
	{/if}
</div>

<style>
	.clean-bar {
		border: 2px solid var(--main-color);
		border-radius: 0.5rem;
		max-width: 800px;
		width: 100%;
		margin: 0.5rem auto;
		padding: 0.25rem 0 0;
		text-align: center;
		flex: none;

		button {
			margin-bottom: 0.25rem;
		}

		span {
			display: inline-block;
			margin: 0 1rem 0.25rem;
		}

		img {
			display: inline-block;
			width: 150px;
			height: 150px;
			object-fit: cover;
			border: 1px solid var(--main-color);
			border-radius: 0.25rem;
			margin: 0.25rem;
		}

		@media (max-width: 700px) {
			margin: 0.25rem auto;

			button {
				font-size: 0.8rem;
				padding: 0.3rem 0.5rem;
			}
		}
	}
</style>
