<script lang="ts">
	import '#lib/styles/global.css';
	import Footer from '#lib/components/Footer.svelte';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
</script>

<main>
	<div class="page">
		{@render children()}
	</div>
	<Footer />
</main>

<style>
	main {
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
