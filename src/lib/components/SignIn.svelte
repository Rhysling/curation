<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import Modal from './Modal.svelte';

	let { isOpen = $bindable(false) }: { isOpen?: boolean } = $props();

	let user = $derived(page.data.user);

	let email = $state('');
	let pw = $state('');
	let isValidEmail: boolean | null = $state(null); // null = not checked yet
	let emailMessage = $state('');
	let submitMessage = $state('');
	let isBusy = $state(false);

	let emailInput: HTMLInputElement | undefined = $state();

	const reset = () => {
		email = '';
		pw = '';
		isValidEmail = null;
		emailMessage = '';
		submitMessage = '';
	};

	const validateEmail = () => {
		email = email.trim();
		if (!email) {
			emailMessage = 'Email required.';
			isValidEmail = false;
			return;
		}
		// No cap on domain-ending length (e.g. .travel, .company).
		isValidEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
		emailMessage = isValidEmail ? '' : "Email address doesn't look right.";
	};

	const signIn = async () => {
		validateEmail();
		if (!isValidEmail) return;

		isBusy = true;
		submitMessage = '';
		try {
			const res = await fetch('/api/auth/login', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ email, pw })
			});
			if (res.ok) {
				reset();
				isOpen = false;
				await invalidateAll();
			} else {
				const body = (await res.json().catch(() => null)) as { message?: string } | null;
				submitMessage = body?.message ?? 'Sign in failed.';
			}
		} catch {
			submitMessage = 'Sign in failed. Check your connection.';
		} finally {
			isBusy = false;
		}
	};

	// A full page load (not goto) so no client-side state from the signed-in session survives.
	const signOut = async () => {
		const res = await fetch('/api/auth/logout', { method: 'POST' }).catch(() => null);
		if (!res?.ok) {
			submitMessage = 'Sign out failed.';
			return;
		}
		location.assign('/curation');
	};

	const onsubmit = (e: SubmitEvent) => {
		e.preventDefault();
		if (user) signOut();
		else signIn();
	};

	const cancel = () => {
		reset();
		isOpen = false;
	};

	$effect(() => {
		if (isOpen && !user) emailInput?.focus();
	});
</script>

<Modal bind:isOpen label={user ? 'Sign Out' : 'Sign In'}>
	<form class="sign-in" {onsubmit}>
		<div class="title">{user ? 'Sign Out' : 'Sign In'}</div>
		{#if user}
			<div>{user.fullName} ({user.email})</div>
		{:else}
			<input
				bind:this={emailInput}
				type="email"
				autocomplete="username"
				placeholder="Email"
				aria-label="Email"
				bind:value={email}
				onblur={validateEmail}
			/>
			<div class="error">{emailMessage}&nbsp;</div>

			<input
				type="password"
				autocomplete="current-password"
				placeholder="Password"
				aria-label="Password"
				bind:value={pw}
			/>
		{/if}
		<div>
			<button type="submit" disabled={isValidEmail === false || isBusy}>Go</button>
			<button type="button" class="secondary" onclick={cancel}>Cancel</button>
		</div>
		<div class="error" role="alert">{submitMessage}&nbsp;</div>
	</form>
</Modal>

<style>
	.title {
		font-size: 1.75rem;
		font-weight: bold;
		text-align: center;
		text-wrap: balance;
	}

	.sign-in {
		display: flex;
		flex-direction: column;
		flex-wrap: nowrap;
		align-items: center;
		padding: 1.2rem;
		background-color: var(--body-background);
		border: 2px solid var(--main-darker);
		border-radius: 0.5rem;
		box-shadow: 2px 2px 2px 1px rgb(0 0 0 / 20%);
		width: min(400px, 80vw);

		input {
			margin: 1rem 0 0;
			width: 200px;
		}

		button {
			margin: 1rem 0.5rem 0;
		}
	}

	.error {
		margin: 0.25rem 0 0;
		color: var(--color-error-text);
		font-size: 0.85rem;
	}
</style>
