<script lang="ts">
	import * as api from '#lib/admin/api.ts';
	import type { AdminUser } from '#lib/admin/types.ts';
	import { validatePassword } from '#lib/admin/validation.ts';
	import Modal from '../Modal.svelte';

	let {
		user,
		onsaved,
		onclose
	}: {
		user: AdminUser;
		onsaved: (user: AdminUser) => void;
		onclose: () => void;
	} = $props();

	let pw = $state('');
	let check: string | null | undefined = $state();
	let submitError = $state('');
	let isBusy = $state(false);

	const validate = () => (check = validatePassword(pw));

	const save = async (e: SubmitEvent) => {
		e.preventDefault();
		if (validate()) return;
		isBusy = true;
		try {
			onsaved(await api.setPassword(user.id, pw));
			onclose();
		} catch (err) {
			submitError = err instanceof Error ? err.message : 'Failed to update password. Please try again.';
		} finally {
			isBusy = false;
		}
	};
</script>

<Modal isOpen disableHideModal label="Set password">
	<form class="set-pw" onsubmit={save}>
		<div class="title">Set Password</div>
		<div class="subtitle">{user.fullName || 'No name'} ({user.email || 'No email'})</div>

		<!-- Lets password managers tie the new password to the account. -->
		<input type="email" autocomplete="username" value={user.email} hidden readonly />
		<input
			type="password"
			autocomplete="new-password"
			aria-label="New password"
			class={check === undefined ? 'info' : check === null ? 'success' : 'error'}
			placeholder="Password"
			onblur={() => pw && validate()}
			bind:value={pw}
		/>

		<div>
			<button type="submit" disabled={isBusy || !!check}>Save</button>
			<button type="button" class="secondary" onclick={onclose}>Cancel</button>
		</div>
		<div class="error" role="alert">{check || submitError}&nbsp;</div>
	</form>
</Modal>

<style>
	.set-pw {
		display: flex;
		flex-direction: column;
		align-items: center;
		padding: 1.2rem;
		background-color: var(--body-background);
		border: 2px solid var(--main-darker);
		border-radius: 0.5rem;
		box-shadow: 2px 2px 2px 1px rgb(0 0 0 / 20%);
		width: min(500px, 80vw);

		.title {
			font-size: 1.5rem;
			font-weight: bold;
			text-align: center;

			@media (max-width: 700px) {
				font-size: 1.2rem;
			}
		}

		.subtitle {
			margin: 0.5rem 0 0;
			font-size: 1.25rem;
			font-weight: bold;
			text-align: center;
			text-wrap: balance;

			@media (max-width: 700px) {
				font-size: 0.9rem;
			}
		}

		input {
			margin: 1.5rem 0 0.5rem;
			text-align: center;
			width: min(300px, 60vw);
		}

		button {
			margin: 1rem 0.1rem 0;
		}
	}

	.error {
		margin: 0.25rem 0 0;
		color: var(--color-error-text);
		font-size: 0.85rem;
	}
</style>
