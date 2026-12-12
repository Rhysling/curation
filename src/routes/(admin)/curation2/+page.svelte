<script lang="ts">
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import SortToggle from '#lib/components/admin/SortToggle.svelte';
	import Menu from '#lib/components/Menu.svelte';
	import { pageTitle } from '#lib/nav.ts';
	import { getSlug, orderBySeq, orderByTs, thumbUrl } from '#lib/pictures.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// svelte-ignore state_referenced_locally
	let isNewestFirst = $state(page.url.searchParams.has('newest') || data.newestFirstPref);
	let ordered = $derived(isNewestFirst ? orderByTs(data.pictures) : orderBySeq(data.pictures));

	onMount(() => {
		const pid = page.url.searchParams.get('pid');
		if (pid) document.getElementById(`c2id-${pid}`)?.scrollIntoView({ block: 'center', behavior: 'instant' });
	});
</script>

<svelte:head>
	<title>{pageTitle('Curation-2')}</title>
</svelte:head>

<div class="page-content">
	<h1 class="title">Curated Pictures</h1>
	<Menu />
	<div class="sort">
		<SortToggle bind:isNewestFirst />
	</div>

	<div class="grid-frame">
		<div class="grid">
			{#each ordered as p (p.id)}
				<div class="pic" id="c2id-{p.id}">
					<a href="/curation?p={encodeURIComponent(getSlug(p.fileName))}">
						<img
							src={p.fileName ? thumbUrl(p.fileName, 480, p.ts) : '/assets/img/zzzzz-no-picture.png'}
							alt={p.description || p.title || getSlug(p.fileName)}
							loading="lazy"
						/></a
					>
					<div class="subtitle" class:deleted={p.isDeleted}>
						{#if p.title}{p.title}<br />{/if}
						{#if p.description}{p.description}<br />{/if}
						{p.id}-{p.seq}-<a href="/admin-pics?pid={p.id}">Edit</a><br />{p.ts}
					</div>
				</div>
			{/each}
		</div>
	</div>

	<Menu />
</div>

<style>
	.page-content {
		display: flex;
		flex-direction: column;
		height: 100%;
		min-height: 0;
	}

	.title {
		font-size: 2rem;
		font-weight: bold;
		text-align: center;
		margin: 1rem auto;
		flex: none;
	}

	.sort {
		text-align: center;
		flex: none;
	}

	.grid-frame {
		border: 3px solid var(--main-color);
		border-radius: 1rem;
		width: 100%;
		max-width: min(800px, 90vw);
		margin: 1rem auto;
		display: flex;
		flex: 1 1 auto;
		min-height: 0;
		overflow: hidden;
	}

	.grid {
		width: 100%;
		padding: 1rem;
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
		align-content: start;
		gap: 0.2rem;
		overflow-y: auto;
		scrollbar-gutter: stable;
	}

	.pic {
		border: 1px solid black;
		background-color: #eeffee;
		display: flex;
		flex-direction: column;
		justify-content: space-between;

		> a {
			text-align: center;

			img {
				max-width: 150px;
				max-height: 150px;
				margin: 0 auto;
			}
		}

		.subtitle {
			line-height: 1em;
			font-size: 0.8rem;
			text-align: center;

			&.deleted {
				color: var(--color-warning-text);
			}
		}
	}
</style>
