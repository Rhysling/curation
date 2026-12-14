<script lang="ts">
	import { browser } from '$app/env';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { onMount, untrack } from 'svelte';
	import Carousel from '#lib/components/carousel/Carousel.svelte';
	import type { AdminPicture } from '#lib/admin/types.ts';
	import EditPicModal from '#lib/components/admin/EditPicModal.svelte';
	import CurationMenu from '#lib/components/CurationMenu.svelte';
	import Menu from '#lib/components/Menu.svelte';
	import Modal from '#lib/components/Modal.svelte';
	import { filterByKeyword, getKeywordsList, normalizeKeyword } from '#lib/keywords.ts';
	import { pageTitle } from '#lib/nav.ts';
	import {
		getSlug,
		orderBySeq,
		orderByTs,
		picUrl,
		thumbSrcset,
		thumbUrl,
		type PublicPicture
	} from '#lib/pictures.ts';
	import { migrateLegacyNewestFirst, saveNewestFirst } from '#lib/sort-pref.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// Initial state comes from the URL (also on the server, so the shared slide renders first).
	// In the browser, prefer location: after Back, page.url is the URL this history entry was
	// first loaded with — the shallow updates below (p, kw, newest) only change location.
	const initial = untrack(() => {
		const q =
			browser && location.pathname === page.url.pathname
				? new URLSearchParams(location.search)
				: page.url.searchParams;
		const keyword = normalizeKeyword(q.get('kw') ?? '');
		const isNewestFirst = q.has('newest') || data.newestFirstPref === true;
		const list = filterByKeyword(isNewestFirst ? orderByTs(data.pictures) : orderBySeq(data.pictures), keyword);
		const p = q.get('p');
		return { keyword, isNewestFirst, ix: Math.max(0, p ? list.findIndex((pic) => getSlug(pic.fileName) === p) : 0) };
	});

	let keyword = $state(initial.keyword);
	let isNewestFirst = $state(initial.isNewestFirst);
	let ixSlide = $state(initial.ix);
	let isOpenModal = $state(false);
	let isOpenEdit = $state(false);

	// Admin edits update this copy in place (a reload brings back the server's list).
	let pictures: PublicPicture[] = $derived(data.pictures);
	let ordered = $derived(isNewestFirst ? orderByTs(pictures) : orderBySeq(pictures));
	let picList = $derived(filterByKeyword(ordered, keyword));
	let keywordsList = $derived(getKeywordsList(pictures));
	let currentPic: PublicPicture | null = $derived(picList[ixSlide] ?? null);

	const setKeyword = (kw: string) => {
		const previousId = currentPic?.id;
		keyword = normalizeKeyword(kw);
		// A new filter starts at its first match; clearing it stays on the picture being viewed.
		ixSlide = keyword ? 0 : Math.max(0, picList.findIndex((p) => p.id === previousId));
	};

	// A picture soft-deleted from here stays on screen until reload (intentional); a destroyed one goes.
	const onPicSaved = (saved: AdminPicture) => {
		const { isMissing: _m, isDeleted: _d, isRss: _r, ...pub } = saved;
		pictures = pictures.map((p) => (p.id === saved.id ? pub : p));
	};

	const onPicDestroyed = (id: number) => {
		pictures = pictures.filter((p) => p.id !== id);
		ixSlide = Math.max(0, Math.min(ixSlide, picList.length - 1));
	};

	const setNewestFirst = (value: boolean) => {
		isNewestFirst = value;
		saveNewestFirst(value);
		ixSlide = 0;
	};

	// Keep the URL in step (p, kw, newest) without adding history entries or reloading data.
	$effect(() => {
		const url = new URL(page.url.href);
		const set = (k: string, v: string | undefined) => (v ? url.searchParams.set(k, v) : url.searchParams.delete(k));
		set('p', currentPic ? getSlug(currentPic.fileName) : undefined);
		set('kw', keyword || undefined);
		set('newest', isNewestFirst ? 'true' : undefined);
		if (url.search !== untrack(() => location.search)) goto(url, { shallow: true, replace: true });
	});

	onMount(() => {
		if (data.newestFirstPref === null && !page.url.searchParams.has('newest')) {
			const legacy = migrateLegacyNewestFirst();
			if (legacy) setNewestFirst(true);
		}
	});

	let headTitle = $derived(currentPic?.title?.trim() || (currentPic ? getSlug(currentPic.fileName) : ''));
</script>

<svelte:head>
	<title>{pageTitle('Curation')}</title>
	<meta name="description" content="Curated pictures from the Polson collection." />
	{#if currentPic}
		<meta property="og:type" content="website" />
		<meta property="og:site_name" content="Polson" />
		<meta property="og:title" content={headTitle} />
		{#if currentPic.description}<meta property="og:description" content={currentPic.description} />{/if}
		<meta property="og:image" content={page.url.origin + picUrl(currentPic.fileName)} />
		<meta property="og:url" content={`${page.url.origin}/curation?p=${encodeURIComponent(getSlug(currentPic.fileName))}`} />
		<meta name="twitter:card" content="summary_large_image" />
	{/if}
</svelte:head>

<div class="page-content">
	<h1 class="title">Curated Pictures</h1>

	<div class="sort">
		{#if !isNewestFirst}
			<span>Displayed in Curation Order</span>
			<span class="dot">&#8226;</span>
			<a
				href="/curation?newest=true"
				onclick={(e) => {
					e.preventDefault();
					setNewestFirst(true);
				}}>Show Newest First</a
			>
		{:else}
			<span>Displayed Newest First</span>
			<span class="dot">&#8226;</span>
			<a
				href="/curation"
				onclick={(e) => {
					e.preventDefault();
					setNewestFirst(false);
				}}>Show in Curation Order</a
			>
		{/if}
	</div>

	<div class="car">
		<Carousel bind:index={ixSlide} slides={picList} containerClass="carousel-container" slideClass="curation-slide">
			{#snippet slide({ slide })}
				<button type="button" class="enlarge-img" title="Click to enlarge" onclick={() => (isOpenModal = true)}>
					<img
						class="carousel-img"
						class:short={(slide.description && slide.description !== slide.title) || slide.link}
						src={thumbUrl(slide.fileName, 1200, slide.ts)}
						srcset={thumbSrcset(slide.fileName, slide.ts)}
						sizes="(max-width: 666px) 90vw, 600px"
						alt={slide.description || slide.title || getSlug(slide.fileName)}
						draggable="false"
					/>
				</button>
				{#if slide.link}
					<div class="slide-title">
						<a href={slide.link} target="_blank" rel="noopener noreferrer">{slide.title || 'Link'}</a>
					</div>
				{:else if slide.title}
					<div class="slide-title">{slide.title}</div>
				{/if}
				{#if slide.description && slide.title != slide.description}
					<div class="slide-description">{slide.description}</div>
				{/if}
			{/snippet}

			{#snippet prev(x)}
				<button title="Previous" aria-label="Previous" class="prev" onclick={x.prev} disabled={!x.canScrollPrev}>
					<svg xmlns="http://www.w3.org/2000/svg" fill="currentColor" viewBox="0 0 24 24" stroke="currentColor">
						<path
							d="M9.343 18.657a1 1 0 0 1-.707-1.707l4.95-4.95-4.95-4.95a1 1 0 0 1 1.414-1.414l5.657 5.657a1 1 0 0 1 0 1.414l-5.657 5.657a1 1 0 0 1-.707.293z"
							transform="rotate(180)"
							transform-origin="center"
						/>
					</svg>
				</button>
			{/snippet}
			{#snippet next(x)}
				<button title="Next" aria-label="Next" class="next" onclick={x.next} disabled={!x.canScrollNext}>
					<svg xmlns="http://www.w3.org/2000/svg" fill="currentColor" viewBox="0 0 24 24" stroke="currentColor">
						<path
							d="M9.343 18.657a1 1 0 0 1-.707-1.707l4.95-4.95-4.95-4.95a1 1 0 0 1 1.414-1.414l5.657 5.657a1 1 0 0 1 0 1.414l-5.657 5.657a1 1 0 0 1-.707.293z"
						/>
					</svg>
				</button>
			{/snippet}
		</Carousel>
		{#if keyword && picList.length === 0 && pictures.length > 0}
			<div class="no-match">No pictures match "{keyword}".</div>
		{/if}
	</div>

	<CurationMenu
		bind:ixSlide
		slideCount={picList.length}
		{currentPic}
		{keyword}
		{setKeyword}
		{keywordsList}
		onedit={page.data.user?.isAdmin ? () => (isOpenEdit = true) : undefined}
	/>
	{#if page.data.user?.isAdmin}
		<Menu />
	{/if}
</div>

<!-- Mounted only while open: it loads the picture's admin record when created. -->
{#if isOpenEdit && currentPic}
	<EditPicModal
		bind:isOpen={isOpenEdit}
		picId={currentPic.id}
		picList={pictures}
		onsaved={onPicSaved}
		ondestroyed={onPicDestroyed}
	/>
{/if}

<Modal bind:isOpen={isOpenModal} label="Enlarged picture">
	<div class="big-picture">
		{#if currentPic}
			<img class="modal-img" src={picUrl(currentPic.fileName, currentPic.ts)} alt={currentPic.description || headTitle} />
		{:else}
			<div class="no-picture">No Picture</div>
		{/if}
	</div>
</Modal>

<style>
	:global(.carousel-container) {
		border: 3px solid var(--main-color);
		border-radius: 0.5rem;
		width: 100%;
		height: 100%;
		min-height: 0;
		padding: 0.3rem 0.3rem 0;
	}

	:global(.curation-slide) {
		gap: 0.5rem;
		padding-bottom: 0.5rem;
	}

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
		line-height: 1.7em;
		margin: 1rem auto 0.5rem;
		flex: none;
	}

	.sort {
		text-align: center;
		flex: none;

		span {
			font-weight: bold;
		}

		span,
		a {
			display: inline-block;
		}

		@media (max-width: 700px) {
			span {
				display: block;
				margin: 0.25rem auto 0;
			}

			span.dot {
				display: none;
			}

			a {
				display: block;
				margin: 0 auto 0.25rem;
			}
		}
	}

	.car {
		width: 100%;
		max-width: min(600px, 90vw);
		margin: 0 auto;
		position: relative;
		flex: 1 1 auto;
		min-height: 0;
		display: flex;
	}

	.prev,
	.next {
		position: absolute;
		top: 50%;
		width: 3rem;
		height: 3rem;
		display: flex;
		justify-content: space-between;
		padding: 0;
		transform: translateY(-50%);
		z-index: 10;

		@media (max-width: 800px) {
			display: none;
		}
	}

	.prev {
		left: -5rem;
	}

	.next {
		right: -5rem;
	}

	.enlarge-img {
		all: unset;
		display: flex;
		flex: 0 1 auto;
		min-height: 0;
		justify-content: center;
		cursor: zoom-in;

		/* Override the global button hover/focus background and outline (buttons.css). Those
		   rules nest under `a.button, button`, i.e. :is(a.button, button), which counts as
		   a.button, so these need the extra :not(:disabled) to win. */
		&:not(:disabled):hover,
		&:not(:disabled):focus {
			background: none;
			outline: none;
		}

		&:not(:disabled):focus-visible {
			outline: 2px solid var(--main-color);
		}
	}

	/* width: 100% fills the frame (scaling small pictures up); max-height caps tall ones and
	   object-fit keeps the aspect ratio. Without an explicit width the browser sizes the image
	   from its srcset w descriptor, which overstates pictures narrower than the thumb width
	   (thumbs never enlarge), so a 500 px picture showed at 250 px. */
	.carousel-img {
		display: block;
		max-width: 100%;
		max-height: 67vh;
		width: 100%;
		height: auto;
		margin: 0 auto;
		min-height: 0;
		object-fit: contain;

		&.short {
			max-height: 62vh;
		}
	}

	.big-picture {
		width: 90vw;
		height: 90vh;
	}

	.modal-img {
		display: block;
		width: 100%;
		height: 100%;
		max-width: 90vw;
		max-height: 90vh;
		object-fit: contain;
	}

	.no-picture {
		font-size: 5rem;
		font-weight: bold;
		text-align: center;
		margin: 0 auto;
	}

	.no-match {
		margin: auto;
		padding: 2rem 1rem;
		font-size: 1.2rem;
		font-style: italic;
		text-align: center;
		color: var(--body-text);
	}

	.slide-title {
		text-align: center;
		margin: 0 auto;
		font-size: 1.1rem;
		text-wrap: balance;
		color: var(--body-text);
		flex: none;
	}

	.slide-description {
		text-align: center;
		margin: 0 auto;
		font-size: 1rem;
		font-style: italic;
		text-wrap: balance;
		color: var(--body-text);
		flex: none;
	}
</style>
