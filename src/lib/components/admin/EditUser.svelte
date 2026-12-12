<script lang="ts">
	import { page } from '$app/state';
	import { untrack } from 'svelte';
	import * as api from '#lib/admin/api.ts';
	import type { AdminUser } from '#lib/admin/types.ts';
	import { validateEmail, validateFullName } from '#lib/admin/validation.ts';

	type Props = {
		userIn: AdminUser;
		userList: AdminUser[];
		isListEditMode: boolean;
		editingUserId: number;
		setEditMode: (userId: number, isEdit: boolean) => void;
		onsaved: (user: AdminUser, previousId: number) => void;
		ondestroyed: (id: number) => void;
		openSetPw: (user: AdminUser) => void;
	};

	let { userIn, userList, isListEditMode, editingUserId, setEditMode, onsaved, ondestroyed, openSetPw }: Props =
		$props();

	type Check = string | null | undefined;

	let isEditMode = $state(false);
	// svelte-ignore state_referenced_locally
	let user: AdminUser = $state({ ...userIn });
	$effect.pre(() => {
		const src = { ...userIn };
		if (!untrack(() => isEditMode)) user = src;
	});
	let checkEmail: Check = $state();
	let checkName: Check = $state();
	let isBusy = $state(false);

	let errors = $derived([checkName, checkEmail].filter((c): c is string => !!c));
	let isSelf = $derived(user.id === page.data.user?.id);
	let isCovered = $derived(isListEditMode && userIn.id !== editingUserId);

	const cls = (c: Check) => (c === undefined ? 'info' : c === null ? 'success' : 'error');

	const checkEmailField = () =>
		(checkEmail =
			validateEmail(user.email) ??
			(userList.some((u) => u.id !== user.id && u.email.toLowerCase() === user.email.trim().toLowerCase())
				? 'Another user already has that email.'
				: null));
	const checkNameField = () => (checkName = validateFullName(user.fullName));

	const startEdit = () => {
		user = { ...userIn };
		isEditMode = true;
		setEditMode(userIn.id, true);
	};

	const endEdit = () => {
		checkEmail = checkName = undefined;
		isEditMode = false;
		setEditMode(0, false);
	};

	const save = async () => {
		checkNameField();
		checkEmailField();
		if (errors.length) return;
		isBusy = true;
		const res = await api.tryAdmin(() => api.saveUser(user));
		isBusy = false;
		// Stay in edit mode on failure so the changes aren't lost.
		if (!res) return;
		const previousId = userIn.id;
		endEdit();
		onsaved(res.value, previousId);
	};

	const cancel = () => {
		user = { ...userIn };
		endEdit();
	};

	const destroy = async () => {
		if (!confirm('Are you sure you want to destroy this user?')) return;
		isBusy = true;
		const res = await api.tryAdmin(() => api.destroyUser(user.id));
		isBusy = false;
		if (!res) return;
		const id = user.id;
		endEdit();
		ondestroyed(id);
	};
</script>

<div class="user-info" data-testid="user-{userIn.id}">
	<div style:font-style={user.id === 0 ? 'italic' : 'normal'}>Id: {user.id}</div>
	<div style:font-style={user.id === 0 ? 'italic' : 'normal'}>{user.id === 0 ? 'New' : ''}</div>
	<div>Full Name:</div>
	<div>
		{#if isEditMode}<input
				type="text"
				class={cls(checkName)}
				aria-label="Full Name"
				placeholder="Full Name"
				onblur={checkNameField}
				bind:value={user.fullName}
			/>
		{:else}{userIn.fullName}
		{/if}
	</div>
	<div>Email:</div>
	<div>
		{#if isEditMode}<input
				type="email"
				class={cls(checkEmail)}
				aria-label="Email"
				placeholder="Email"
				onblur={checkEmailField}
				bind:value={user.email}
			/>
		{:else}{userIn.email}
		{/if}
	</div>
	<div>&nbsp;</div>
	<div>
		{#if isEditMode && !isSelf}
			<label><input type="checkbox" bind:checked={user.isAdmin} /> Is Admin</label>
			<label><input type="checkbox" bind:checked={user.isDisabled} /> Is Disabled</label>
			<label><input type="checkbox" bind:checked={user.isDeleted} /> Is Deleted</label>
		{:else}
			{#if user.isAdmin}<span class="warning">Admin</span>{/if}
			{#if user.isDisabled}<span class="warning">Disabled</span>{/if}
			{#if user.isDeleted}<span class="warning">Deleted</span>{/if}
		{/if}
		{#if !userIn.hasPw && userIn.id !== 0}<span class="warning">No Pw</span>{/if}
	</div>
	{#if isEditMode && user.id !== 0 && !isSelf}
		<div><button class="small" onclick={destroy} disabled={isBusy}>Destroy</button></div>
	{/if}
	{#if errors.length}
		<div class="messages" role="alert">{errors.join(' ')}</div>
	{/if}
	<div class="cover" class:visible={isCovered}></div>
</div>

<div class="user-controls" data-testid="user-controls-{userIn.id}">
	{#if isEditMode}
		<div>
			<button onclick={save} disabled={isBusy || errors.length > 0}>Save</button><br />
			<button onclick={cancel} class="secondary" disabled={isBusy}>Cancel</button>
		</div>
	{:else}
		<div>
			<button onclick={startEdit}>Edit</button><br />
			{#if userIn.id !== 0}<button onclick={() => openSetPw(userIn)}>Set Pw</button>{/if}
		</div>
	{/if}
	<div class="cover" class:visible={isCovered}></div>
</div>

<style>
	.user-info {
		position: relative;
		display: grid;
		grid-template-columns: 6rem auto;
		padding: 0.5rem;
		line-height: 1.8rem;
		background-color: var(--light-background);
		overflow-wrap: anywhere;

		> div {
			min-height: 1.5rem;
		}

		label {
			display: inline-block;
			margin: 0 1rem 0 0;
			color: inherit;
		}

		input[type='checkbox'] {
			margin: 0;
		}

		input:not([type='checkbox']) {
			font-size: 0.9rem;
			width: min(300px, 80%);
			padding: 0.2rem 0.4rem;
		}

		.messages {
			grid-column: 1 / -1;
			line-height: 1.3;
			font-size: 0.85rem;
			color: var(--color-error-text);
		}
	}

	.user-controls {
		position: relative;
		display: flex;
		align-items: center;

		button {
			margin: 0.3rem 0 0.3rem 0.6rem;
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

	.warning {
		display: inline-block;
		font-style: italic;
		font-weight: bold;
		color: var(--color-warning-text);
		margin: 0 1rem 0 0;
	}
</style>
