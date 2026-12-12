<script lang="ts">
	import * as api from '#lib/admin/api.ts';
	import type { AdminPicture } from '#lib/admin/types.ts';
	import Modal from '../Modal.svelte';
	import EditPic from './EditPic.svelte';

	/*
		Edits one picture from the Curation page. Mount it only while open: it loads the
		admin record (all columns) once, when created.
	*/
	let {
		isOpen = $bindable(true),
		picId,
		picList,
		onsaved,
		ondestroyed
	}: {
		isOpen: boolean;
		picId: number;
		/** For the unique-name check. */
		picList: { id: number; fileName: string }[];
		onsaved: (pic: AdminPicture) => void;
		ondestroyed: (id: number) => void;
	} = $props();

	let pic: AdminPicture | null = $state(null);
	let loadError = $state('');

	// svelte-ignore state_referenced_locally
	api.getPicture(picId).then(
		(p) => (pic = p),
		(e: Error) => (loadError = e.message)
	);
</script>

<Modal bind:isOpen label="Edit picture">
	<div class="wrap">
		{#if pic}
			<EditPic
				picItem={pic}
				{picList}
				isListEditMode={false}
				editingPicId={pic.id}
				isEditOnly
				setEditMode={(_id, isEdit) => {
					if (!isEdit) isOpen = false; // Cancel
				}}
				onsaved={(saved) => {
					onsaved(saved);
					isOpen = false;
				}}
				ondestroyed={(id) => {
					ondestroyed(id);
					isOpen = false;
				}}
			/>
		{:else if loadError}
			<div class="error">{loadError}</div>
		{:else}
			<div>Loading…</div>
		{/if}
	</div>
</Modal>

<style>
	.wrap {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 1rem;
		padding: 2rem;
		border-radius: 0.5rem;
		background-color: rgb(255 255 255 / 0.8);
		max-height: 90vh;
		overflow-y: auto;

		> :global(.pic-info) {
			border: 2px solid var(--main-color);
			border-radius: 0.5rem;
		}
	}

	.error {
		color: var(--color-error-text);
	}
</style>
