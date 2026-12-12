<script lang="ts">
	import '#lib/styles/global.css';
	import { onMount } from 'svelte';
	import Footer from '#lib/components/Footer.svelte';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	// Lets browser tests wait until event handlers are attached.
	onMount(() => document.documentElement.setAttribute('data-hydrated', ''));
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
