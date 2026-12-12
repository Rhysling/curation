<script lang="ts">
	import { page } from '$app/state';
	import { getMenuRoutes } from '#lib/nav.ts';

	// Admin routes are added once sign-in exists (Phase 2).
	let menuRoutes = $derived(getMenuRoutes(false));
</script>

<nav class="menu">
	{#if page.url.pathname !== '/'}
		<a class="button" href="/">Home</a>
	{/if}
	{#each menuRoutes as route (route.path)}
		<a
			class="button"
			href={route.path}
			aria-current={route.path === page.url.pathname ? 'page' : undefined}>{route.title}</a
		>
	{/each}
</nav>

<style>
	.menu {
		margin: 0.5rem auto;
		text-align: center;

		a {
			margin-bottom: 0.5rem;

			@media (max-width: 700px) {
				font-size: 0.8rem;
				padding: 0.3rem 0.5rem;
			}
		}
	}
</style>
