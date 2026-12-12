<script lang="ts">
	import { page } from '$app/state';
	import { onMount, tick } from 'svelte';
	import { emptyPicture, type AdminPicture } from '#lib/admin/types.ts';
	import CleanPics from '#lib/components/admin/CleanPics.svelte';
	import EditPic from '#lib/components/admin/EditPic.svelte';
	import SortToggle from '#lib/components/admin/SortToggle.svelte';
	import Menu from '#lib/components/Menu.svelte';
	import { pageTitle } from '#lib/nav.ts';
	import { orderBySeq, orderByTs } from '#lib/pictures.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// Edits update this copy; a reload (or Clean / Resequence) replaces it.
	let pictures: AdminPicture[] = $derived(data.pictures);
	// svelte-ignore state_referenced_locally
	let isNewestFirst = $state(page.url.searchParams.has('newest') || data.newestFirstPref);
	let hideDeleted = $state(false);
	let isListEditMode = $state(false);
	let editingPicId = $state(0);
	let newPic = $state(emptyPicture());

	let ordered = $derived(isNewestFirst ? orderByTs(pictures) : orderBySeq(pictures));
	let display = $derived([newPic, ...(hideDeleted ? ordered.filter((p) => !p.isDeleted) : ordered)]);

	const scrollToPic = (id: number | string) =>
		document.getElementById(`pcid-${id}`)?.scrollIntoView({ block: 'center', behavior: 'instant' });

	onMount(() => {
		const pid = page.url.searchParams.get('pid');
		if (pid) scrollToPic(pid);
	});

	const setEditMode = (picId: number, isEdit: boolean) => {
		editingPicId = picId;
		isListEditMode = isEdit;
	};

	const onsaved = async (saved: AdminPicture, previousId: number) => {
		if (previousId === 0) {
			newPic = emptyPicture();
			pictures = [saved, ...pictures];
			await tick();
			scrollToPic(saved.id);
		} else {
			pictures = pictures.map((p) => (p.id === saved.id ? saved : p));
		}
	};

	const ondestroyed = (id: number) => (pictures = pictures.filter((p) => p.id !== id));
</script>

<svelte:head>
	<title>{pageTitle('Admin Pictures')}</title>
</svelte:head>

<div class="page-content">
	<h1 class="title">Admin Pictures</h1>

	<CleanPics {isListEditMode} refreshPicList={(pics) => (pictures = pics)} />
	<div class="sort">
		<SortToggle bind:isNewestFirst />
		<span class="dot">&#8226;</span>
		<label>Hide Deleted: <input type="checkbox" bind:checked={hideDeleted} /></label>
	</div>
	<div class="pic-list">
		{#each display as pic (pic.id)}
			<EditPic picItem={pic} picList={pictures} {isListEditMode} {editingPicId} {setEditMode} {onsaved} {ondestroyed} />
		{/each}
	</div>

	<Menu />
</div>

<style>
	.page-content {
		display: flex;
		flex-direction: column;
		height: 100%;
		min-height: 0;
	}

	.title {
		font-size: 2rem;
		font-weight: bold;
		text-align: center;
		margin: 1rem auto;
		flex: none;
	}

	.sort {
		text-align: center;
		flex: none;

		label {
			display: inline-block;
			font-weight: bold;
			color: inherit;
		}

		input {
			margin: 0;
		}

		@media (max-width: 700px) {
			.dot {
				display: none;
			}

			label {
				display: block;
			}
		}
	}

	.pic-list {
		display: grid;
		grid-template-columns: 150px minmax(0, 3fr) minmax(0, 1fr);
		align-content: start;
		gap: 0.5rem 0;
		max-width: min(800px, 96vw);
		margin: 0.5rem auto;
		width: 100%;
		flex: 1 1 auto;
		min-height: 0;
		overflow-y: auto;

		@media (max-width: 700px) {
			grid-template-columns: minmax(0, min(150px, 1fr)) minmax(0, 2fr) auto;
			margin: 0.25rem auto;
			scrollbar-width: thin;
			width: 98vw;
		}
	}
</style>
