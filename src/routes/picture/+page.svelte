<script lang="ts">
	import { page } from '$app/state';
	import ZoomViewer from '#lib/components/ZoomViewer.svelte';
	import { pageTitle } from '#lib/nav.ts';
	import { picUrl, thumbSrcset, thumbUrl } from '#lib/pictures.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let pic = $derived(data.pic);
	let title = $derived(pic.title?.trim() || data.slug);
	let alt = $derived(pic.description || title);
	let isZoomOpen = $state(false);
</script>

<svelte:head>
	<title>{pageTitle(title)}</title>
	{#if pic.description}<meta name="description" content={pic.description} />{/if}
	<link rel="canonical" href={`${page.url.origin}/picture?p=${encodeURIComponent(data.slug)}`} />
	<meta property="og:type" content="website" />
	<meta property="og:site_name" content="Polson" />
	<meta property="og:title" content={title} />
	{#if pic.description}<meta property="og:description" content={pic.description} />{/if}
	<meta property="og:image" content={page.url.origin + picUrl(pic.fileName)} />
	<meta property="og:url" content={`${page.url.origin}/picture?p=${encodeURIComponent(data.slug)}`} />
	<meta name="twitter:card" content="summary_large_image" />
</svelte:head>

<div class="picture-page">
	<div class="pic-container">
		<button class="zoom-btn" onclick={() => (isZoomOpen = true)} title="Click to enlarge">
			<img
				src={thumbUrl(pic.fileName, 1200, pic.ts)}
				srcset={thumbSrcset(pic.fileName, pic.ts)}
				sizes="(max-width: 870px) 92vw, 800px"
				{alt}
			/>
		</button>
	</div>

	{#if pic.link}
		<div class="title">
			<a href={pic.link} target="_blank" rel="noopener noreferrer">{pic.title || 'Link'}</a>
		</div>
	{:else if pic.title}
		<h1 class="title">{pic.title}</h1>
	{/if}

	{#if pic.description && pic.description !== pic.title}
		<div class="description">{pic.description}</div>
	{/if}

	<div class="to-curation">
		<a href={`/curation?p=${encodeURIComponent(data.slug)}`}>Go to Curation</a>
	</div>
</div>

{#if isZoomOpen}
	<ZoomViewer src={picUrl(pic.fileName, pic.ts)} {alt} onclose={() => (isZoomOpen = false)} />
{/if}

<style>
	/* The layout's .page clips to the viewport; this page scrolls within it instead. */
	.picture-page {
		height: 100%;
		overflow-y: auto;
	}

	.pic-container {
		display: flex;
		flex-flow: column nowrap;
		justify-content: center;
		align-items: center;
		border: 3px solid var(--main-color);
		border-radius: 1rem;
		background-color: white;
		max-width: min(800px, 92vw);
		max-height: 80vh;
		margin: 1.5rem auto 1rem;
		padding: 1rem;

		.zoom-btn {
			display: block;
			width: 100%;
			margin: 0;
			padding: 0;
			border: none;
			background: none;
			cursor: zoom-in;

			&:hover,
			&:focus {
				background: none;
			}
		}

		img {
			display: block;
			width: 100%;
			max-height: 75vh;
			object-fit: contain;
		}
	}

	.title {
		text-align: center;
		font-size: 1.2rem;
		font-weight: bold;
		color: var(--body-text);
		margin: 0;
	}

	.description {
		text-align: center;
		font-size: 1rem;
		font-style: italic;
		text-wrap: balance;
		margin: 0.5rem 1rem 0;
		padding: 0 2rem;
	}

	.to-curation {
		text-align: center;
		margin: 0.5rem 1rem 1rem;
	}

	@media (max-height: 700px) {
		.pic-container {
			margin: 0.5rem auto;
		}

		.description {
			font-size: 1.5rem;
		}
	}
</style>
