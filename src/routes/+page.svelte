<script lang="ts">
	import Menu from '#lib/components/Menu.svelte';
	import { pageTitle } from '#lib/nav.ts';
</script>

<svelte:head>
	<title>{pageTitle('Home')}</title>
</svelte:head>

<div class="hero-box">
	<div class="hero">
		<img src="/assets/img/PolsonLogo_900x400.png" alt="Polson Company" width="900" height="400" />
		<hr />
		<p class="contact">
			Contact: <a href="mailto:rkummer@polson.com?subject=Polson">Bob Kummer</a>
		</p>
	</div>
</div>

<Menu />

<style>
	.hero-box {
		margin: 1rem auto;
		padding: 2rem 2rem 1rem;
		max-width: 980px;
	}

	.hero {
		text-align: center;
		padding: 2rem;
		background-color: #fff;
		border-radius: 16px;
		border: 1px solid rgba(0, 0, 0, 0.2);
		box-shadow: 0 1px 12px 0 rgba(0, 0, 0, 0.5);

		p {
			margin: 1rem 0 0;
			font-size: 1.25rem;
			font-weight: bold;
			color: var(--dark-color);
		}

		@media (max-width: 700px) {
			padding: 1rem;
			border-radius: 10px;
		}
	}
</style>
