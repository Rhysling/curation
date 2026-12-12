<script lang="ts">
	import Menu from '#lib/components/Menu.svelte';
	import { pageTitle } from '#lib/nav.ts';

	let adminValue = $state('Not loaded');
	let securedValue = $state('Not loaded');

	/** Fetches a test endpoint and shows its text, or the HTTP status on failure. */
	const load = async (url: string): Promise<string> => {
		try {
			const res = await fetch(url);
			return res.ok ? await res.text() : `Get failed (${res.status})`;
		} catch {
			return 'Error loading value';
		}
	};
</script>

<svelte:head>
	<title>{pageTitle('Testing')}</title>
</svelte:head>

<div class="testing-page">
	<div class="mix">Testing Here</div>

	<div class="test">
		<div class="title">Admin value:</div>
		<div data-testid="admin-value">{adminValue}</div>
		<div>
			<button onclick={async () => (adminValue = await load('/api/test/admin'))}>Go</button>
			<button onclick={() => (adminValue = 'Reset')}>Reset</button>
		</div>
	</div>

	<div class="test">
		<div class="title">Secured value:</div>
		<div data-testid="secured-value">{securedValue}</div>
		<div>
			<button onclick={async () => (securedValue = await load('/api/test/secured'))}>Go</button>
			<button onclick={() => (securedValue = 'Reset')}>Reset</button>
		</div>
	</div>

	<br />
	<Menu />
</div>

<style>
	/* The layout's .page clips to the viewport; this page scrolls within it instead. */
	.testing-page {
		height: 100%;
		overflow-y: auto;
	}

	.mix {
		font-size: 3rem;
		font-weight: bold;
		text-align: center;
		margin: 2rem auto;
	}

	.test {
		max-width: 600px;
		margin: 1rem auto;

		.title {
			font-weight: bold;
		}

		button {
			margin: 0.5rem 1rem 0 0;
		}
	}
</style>
