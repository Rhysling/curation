<script lang="ts">
	import { untrack } from 'svelte';
	import * as api from '#lib/admin/api.ts';
	import type { AdminPicture } from '#lib/admin/types.ts';
	import { isSlugTaken, normalizeLink, validateFileName, validateLink } from '#lib/admin/validation.ts';
	import { getSlug, thumbUrl } from '#lib/pictures.ts';
	import PicDrop from './PicDrop.svelte';

	/*
		One picture as three grid cells (image, fields, buttons), for the Admin Pictures list and
		the Curation page's edit modal. Calls the admin API itself; the parent updates its list
		through onsaved / ondestroyed. While one row is edited the others are covered.
	*/
	type Props = {
		picItem: AdminPicture;
		/** For the unique-name check. */
		picList: { id: number; fileName: string }[];
		isListEditMode: boolean;
		editingPicId: number;
		setEditMode: (picId: number, isEdit: boolean) => void;
		onsaved: (pic: AdminPicture, previousId: number) => void;
		ondestroyed: (id: number) => void;
		/** Always in edit mode (the modal). */
		isEditOnly?: boolean;
	};

	let {
		picItem,
		picList,
		isListEditMode,
		editingPicId,
		setEditMode,
		onsaved,
		ondestroyed,
		isEditOnly = false
	}: Props = $props();

	type Check = string | null | undefined; // undefined = not checked, null = valid, string = error

	// svelte-ignore state_referenced_locally
	let isEditMode = $state(isEditOnly);
	// Local copy; follows the parent's row (e.g. after Resequence) except while editing.
	// svelte-ignore state_referenced_locally
	let pic: AdminPicture = $state({ ...picItem });
	$effect.pre(() => {
		const src = { ...picItem };
		if (!untrack(() => isEditMode)) pic = src;
	});
	let tsText = $state('');
	let keywordsText = $state('');
	let checkSeq: Check = $state();
	let checkFileName: Check = $state();
	let checkLink: Check = $state();
	let isBusy = $state(false);

	let errors = $derived([checkSeq, checkFileName, checkLink].filter((c): c is string => !!c));
	let isCovered = $derived(isListEditMode && picItem.id !== editingPicId);

	const cls = (c: Check) => (c === undefined ? 'info' : c === null ? 'success' : 'error');

	const validateSeq = () => (checkSeq = Number.isInteger(pic.seq) ? null : 'Seq must be a whole number.');
	const validateName = () => {
		// A row without an image keeps no file name until one is uploaded.
		if (!picItem.fileName && !pic.fileName) return (checkFileName = null);
		checkFileName =
			validateFileName(pic.fileName) ??
			(isSlugTaken(picList, pic.fileName, pic.id) ? `Another picture is already named "${getSlug(pic.fileName)}".` : null);
		return checkFileName;
	};
	const validateLinkField = () => (checkLink = validateLink(pic.link));
	const validateAll = () => {
		validateSeq();
		validateName();
		validateLinkField();
		return errors.length === 0;
	};

	const resetChecks = () => {
		checkSeq = checkFileName = checkLink = undefined;
	};

	const startEdit = () => {
		pic = { ...picItem };
		tsText = pic.ts ? String(pic.ts) : '';
		keywordsText = pic.keywords.join(',');
		isEditMode = true;
		setEditMode(picItem.id, true);
	};

	const endEdit = () => {
		resetChecks();
		setEditMode(0, false);
		isEditMode = isEditOnly;
		// svelte-ignore state_referenced_locally
	if (isEditOnly) startEdit();
	};

	/** The fields as typed, cleaned like the server will. */
	const edited = (): AdminPicture => ({
		...pic,
		ts: Number.parseInt(tsText, 10) || 0,
		keywords: keywordsText.split(','),
		link: normalizeLink(pic.link)
	});

	const run = async <T,>(fn: () => Promise<T>) => {
		isBusy = true;
		try {
			return await api.tryAdmin(fn);
		} finally {
			isBusy = false;
		}
	};

	const save = async () => {
		if (!validateAll()) return;
		const res = await run(() => api.savePicture(edited()));
		if (!res) return;
		onsaved(res.value, picItem.id);
		endEdit();
	};

	const upload = async (file: File) => {
		// File name comes from the file; the other fields must be valid first.
		validateSeq();
		validateLinkField();
		if (checkSeq || checkLink) return;
		const res = await run(() => api.uploadPicture(edited(), file));
		if (!res) return;
		onsaved(res.value, picItem.id);
		endEdit();
	};

	const setRss = async () => {
		const res = await run(() => api.savePicture({ ...picItem, isRss: true }));
		if (res) onsaved(res.value, picItem.id);
	};

	const destroy = async () => {
		if (!confirm(`Are you sure you want to DESTROY picture Id ${pic.id}? This action cannot be undone.`)) return;
		const id = pic.id;
		const res = await run(() => api.destroyPicture(id));
		if (!res) return;
		endEdit();
		ondestroyed(id);
	};

	const cancel = () => {
		pic = { ...picItem };
		endEdit();
	};

	// svelte-ignore state_referenced_locally
	if (isEditOnly) startEdit();

	const fmtTs = (ts: number) => new Date(ts * 1000).toLocaleString();
</script>

<div class="pic-cell" id="pcid-{picItem.id}">
	{#if isEditMode}
		<PicDrop onfile={upload} />
	{:else}
		<img
			class="pic-img"
			src={picItem.fileName ? thumbUrl(picItem.fileName, 480, picItem.ts) : '/assets/img/zzzzz-no-picture.png'}
			alt={picItem.description || picItem.title || getSlug(picItem.fileName) || 'No picture'}
			title={`ID: ${picItem.id} | ${picItem.description ?? ''}`}
		/>
	{/if}
	<div class="cover" class:visible={isCovered}></div>
</div>

<div class="pic-info" data-testid="pic-info-{picItem.id}">
	<div>
		<span style:font-style={pic.id === 0 ? 'italic' : 'normal'}>Id: {pic.id === 0 ? 'New' : pic.id}</span>
		{#if isEditMode}<input
				type="number"
				step="1"
				class={cls(checkSeq)}
				style:width="5rem"
				aria-label="Seq"
				onblur={validateSeq}
				bind:value={pic.seq}
			/>
		{:else}<span>Seq: {pic.seq}</span>
		{/if}
		{#if isEditMode && picItem.fileName}<input
				type="text"
				class={cls(checkFileName)}
				aria-label="File name"
				onblur={validateName}
				bind:value={pic.fileName}
			/>
		{:else}<span style:font-style={pic.fileName ? 'normal' : 'italic'}>{pic.fileName || 'No Filename'}</span>
		{/if}
	</div>
	<div>
		{#if isEditMode}<input
				type="text"
				class="plain"
				aria-label="Title"
				placeholder="Title"
				bind:value={() => pic.title ?? '', (v) => (pic.title = v)}
			/>
		{:else}<span style:font-style={pic.title ? 'normal' : 'italic'}>{pic.title || 'No Title'}</span>
		{/if}
	</div>
	<div>
		{#if isEditMode}<input
				type="text"
				class="plain"
				aria-label="Description"
				placeholder="Description"
				bind:value={() => pic.description ?? '', (v) => (pic.description = v)}
			/>
		{:else}<span style:font-style={pic.description ? 'normal' : 'italic'}>{pic.description || 'No Description'}</span>
		{/if}
	</div>
	<div>
		{#if isEditMode}<input
				type="text"
				class={cls(checkLink)}
				aria-label="Link URL"
				placeholder="Link URL"
				onblur={validateLinkField}
				bind:value={() => pic.link ?? '', (v) => (pic.link = v)}
			/>
		{:else}<span style:font-style={pic.link ? 'normal' : 'italic'}>{pic.link || 'No Link URL'}</span>
		{/if}
	</div>
	<div>
		{#if isEditMode}<input type="text" class="plain" aria-label="Timestamp" placeholder="Timestamp" bind:value={tsText} />
			<button class="small" onclick={() => (tsText = String(Math.floor(Date.now() / 1000)))}>Now</button>
		{:else if pic.ts}
			<span>Ts:{pic.ts}</span>
			<span class="ts-date">({fmtTs(pic.ts)})</span>
		{:else}
			<span style="font-style:italic;">No Timestamp</span>
		{/if}
	</div>
	<div>
		{#if isEditMode}<input
				type="text"
				class="plain"
				aria-label="Keywords"
				placeholder="key,words,here"
				bind:value={keywordsText}
			/>
		{:else}Keywords: {pic.keywords.join(',')}
		{/if}
	</div>
	<div>
		{#if isEditMode}
			<label class="check"><span>Is Deleted</span> <input type="checkbox" bind:checked={pic.isDeleted} /></label>
			{#if pic.id}<button class="small" onclick={destroy} disabled={isBusy}>Destroy</button>{/if}
		{:else}
			{#if pic.isDeleted}<span class="warning">Deleted</span>{/if}
			{#if pic.isMissing}<span class="error">Missing</span>{/if}
			{#if !pic.seq && pic.id !== 0}<span class="error">Orphan</span>{/if}
		{/if}
	</div>
	{#if errors.length}
		<div class="messages" role="alert">{errors.join(' ')}</div>
	{/if}
	<div class="cover" class:visible={isCovered}></div>
</div>

<div class="pic-controls" data-testid="pic-controls-{picItem.id}">
	{#if isEditMode}
		<div>
			<button onclick={save} disabled={isBusy || errors.length > 0}>Save</button>
			<button onclick={cancel} class="secondary" disabled={isBusy}>Cancel</button>
		</div>
	{:else}
		<div>
			<button onclick={startEdit}>Edit</button>
			{#if !pic.isRss && pic.id !== 0}<button onclick={setRss} disabled={isBusy}>RSS</button>{/if}
		</div>
	{/if}
	<div class="cover" class:visible={isCovered}></div>
</div>

<style>
	.pic-cell {
		position: relative;
		background-color: white;
	}

	.pic-img {
		display: block;
		width: 100%;
		max-width: 150px;
		aspect-ratio: 1 / 1;
		object-fit: cover;
	}

	.pic-info {
		position: relative;
		padding: 0.5rem;
		line-height: 1.8rem;
		background-color: var(--light-background);
		min-width: 0;
		overflow-wrap: anywhere;

		span {
			display: inline-block;
			margin: 0;
			padding: 0 0.25rem 0 0;
			min-width: 4rem;
			max-width: 100%;
			overflow-wrap: anywhere;
		}

		input:not([type='checkbox']) {
			font-size: 0.9rem;
			width: min(300px, 70%);
			padding: 0.2rem 0.4rem;

			@media (max-width: 700px) {
				font-size: 0.8rem;
			}
		}

		input[type='checkbox'] {
			width: auto;
			margin: 0 0.5rem 0 0;
		}

		.check {
			display: inline;
			color: inherit;
		}

		.ts-date {
			font-size: 0.8rem;
		}

		.messages {
			line-height: 1.3;
			font-size: 0.85rem;
			color: var(--color-error-text);
		}

		@media (max-width: 700px) {
			line-height: 1.2rem;
		}
	}

	.pic-controls {
		position: relative;
		display: flex;
		align-items: center;

		button {
			margin: 0.3rem 0.6rem;

			@media (max-width: 700px) {
				display: block;
				font-size: 0.85rem;
				padding: 0.25rem 0.5rem;
			}
		}
	}

	.cover {
		position: absolute;
		inset: 0;
		background-color: rgba(0, 0, 0, 0.4);
		z-index: 10;
		display: none;

		&.visible {
			display: block;
		}
	}

	span {
		&.error,
		&.warning {
			font-style: italic;
			font-weight: bold;
			margin: 0 1rem 0 0;
		}

		&.error {
			color: var(--color-error-text);
		}

		&.warning {
			color: var(--color-warning-text);
		}
	}
</style>
