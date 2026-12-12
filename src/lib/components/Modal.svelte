<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		isOpen = $bindable(false),
		disableHideModal = false,
		label = 'Dialog',
		children
	}: {
		isOpen?: boolean;
		/** Ignore Escape, backdrop clicks and hide the close button. */
		disableHideModal?: boolean;
		/** Accessible name of the dialog. */
		label?: string;
		children: Snippet;
	} = $props();

	const hideModal = () => {
		if (!disableHideModal) isOpen = false;
	};

	// Listen on the window so Escape works wherever focus is, not only inside the modal.
	const onWindowKeydown = (e: KeyboardEvent) => {
		if (isOpen && e.key === 'Escape') hideModal();
	};
</script>

<svelte:window onkeydown={onWindowKeydown} />

{#if isOpen}
	<!-- Escape is handled on the window, so the backdrop needs no key handler. -->
	<!-- svelte-ignore a11y_no_static_element_interactions, a11y_click_events_have_key_events -->
	<div class="modal" onclick={hideModal}>
		{#if !disableHideModal}
			<button type="button" class="close" onclick={hideModal} title="Close" aria-label="Close">X</button>
		{/if}
		<!-- svelte-ignore a11y_click_events_have_key_events -->
		<div
			class="content"
			role="dialog"
			aria-modal="true"
			aria-label={label}
			tabindex="-1"
			onclick={(e) => e.stopPropagation()}
		>
			{@render children()}
		</div>
	</div>
{/if}

<style>
	.modal {
		position: fixed;
		z-index: 100;
		inset: 0;
		overflow: auto;
		background-color: rgba(0, 0, 0, 0.4);
		display: flex;
		justify-content: center;
		align-items: center;
	}

	.close {
		position: absolute;
		top: 1rem;
		right: 1rem;
		margin: 0;
		padding: 0.2rem 0.5rem;
		color: white;
		background: none;
		font-size: 2rem;
		line-height: 1.2;
		border: 2px solid white;
		border-radius: 2px;
		z-index: 110;

		&:hover,
		&:focus {
			color: white;
			background: none;
		}
	}

	.content {
		display: flex;
		flex-direction: column;
		justify-content: center;
		align-items: center;
		min-width: min(400px, 90vw);
		min-height: 200px;
		max-width: 90vw;
		max-height: 90vh;
		outline: none;
	}
</style>
