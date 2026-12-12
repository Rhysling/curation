<script lang="ts">
	import '#lib/styles/global.css';
	import { browser } from '$app/env';
	import { afterNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import Footer from '#lib/components/Footer.svelte';
	import { pageName } from '#lib/nav.ts';
	import { initTracker, trackPageview } from '#lib/tracker.ts';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	// Lets browser tests wait until event handlers are attached.
	onMount(() => document.documentElement.setAttribute('data-hydrated', ''));

	// Traffic: a pageview for the first page and each navigation, but not for shallow URL updates
	// (e.g. the Curation page's ?p=), which SvelteKit 3 also reports to navigation hooks.
	// Admins aren't counted.
	if (browser) initTracker(() => !!page.data.user?.isAdmin);
	afterNavigate(({ to, shallow }) => {
		if (to?.url && !shallow) trackPageview(to.url, pageName(to.url.pathname));
	});
</script>

<div class="app">
	<main class="page">
		{@render children()}
	</main>
	<Footer />
</div>

<style>
	.app {
		height: 99.9vh; /* fallback for browsers without dvh */
		height: 99.9dvh; /* tracks the visible viewport on iOS Safari */
		display: grid;
		grid-template-rows: 1fr auto;
	}

	.page {
		min-height: 0;
		overflow: hidden;
	}
</style>
