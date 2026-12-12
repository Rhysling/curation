<script lang="ts">
	import * as api from '#lib/admin/api.ts';
	import { emptyUser, type AdminUser } from '#lib/admin/types.ts';
	import EditPw from './EditPw.svelte';
	import EditUser from './EditUser.svelte';

	let users: AdminUser[] = $state([]);
	let newUser = $state(emptyUser());
	let loadError = $state('');
	let isListEditMode = $state(false);
	let editingUserId = $state(0);
	let pwUser: AdminUser | null = $state(null);

	let display = $derived([newUser, ...users]);

	api.getUsers().then(
		(list) => (users = list),
		(e: Error) => (loadError = e.message)
	);

	const setEditMode = (userId: number, isEdit: boolean) => {
		editingUserId = userId;
		isListEditMode = isEdit;
	};

	const onsaved = (saved: AdminUser, previousId: number) => {
		if (previousId === 0) {
			newUser = emptyUser();
			users = [...users, saved];
		} else users = users.map((u) => (u.id === saved.id ? saved : u));
	};
</script>

{#if loadError}
	<div class="error">{loadError}</div>
{/if}
<div class="user-list">
	{#each display as user (user.id)}
		<EditUser
			userIn={user}
			userList={users}
			{isListEditMode}
			{editingUserId}
			{setEditMode}
			{onsaved}
			ondestroyed={(id) => (users = users.filter((u) => u.id !== id))}
			openSetPw={(u) => (pwUser = u)}
		/>
	{/each}
</div>

{#if pwUser}
	<EditPw user={pwUser} onsaved={(u) => onsaved(u, u.id)} onclose={() => (pwUser = null)} />
{/if}

<style>
	.user-list {
		display: grid;
		grid-template-columns: 1fr 7rem;
		gap: 0.5rem 0;
		max-width: 600px;
		margin: 1rem auto;
	}

	.error {
		text-align: center;
		color: var(--color-error-text);
	}
</style>
