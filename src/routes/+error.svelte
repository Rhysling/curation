<script lang="ts">
	import { page } from '$app/state';
	import Menu from '#lib/components/Menu.svelte';
	import { pageTitle } from '#lib/nav.ts';

	let heading = $derived(page.status === 404 ? 'Page not found' : 'Something went wrong');
</script>

<svelte:head>
	<title>{pageTitle(heading)}</title>
</svelte:head>

<div class="error-box">
	<h1>{heading}</h1>
	<p>{page.status}{page.error?.message ? ` — ${page.error.message}` : ''}</p>
</div>

<Menu />

<style>
	.error-box {
		margin: 3rem auto 1rem;
		padding: 0 1rem;
		max-width: 600px;
		text-align: center;

		h1 {
			font-size: 1.75rem;
			margin-bottom: 0.5rem;
		}

		p {
			color: var(--color-error-text);
		}
	}
</style>
