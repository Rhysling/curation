<script lang="ts">
	import { fly } from 'svelte/transition';
	import { cubicOut } from 'svelte/easing';
	import { getSlug, type PublicPicture } from '#lib/pictures.ts';
	import { getSuggestions } from '#lib/keywords.ts';
	import NavButton from './NavButton.svelte';

	let {
		ixSlide = $bindable(0),
		slideCount,
		currentPic,
		keyword,
		setKeyword,
		keywordsList = [],
		onedit
	}: {
		ixSlide: number;
		slideCount: number;
		currentPic: PublicPicture | null;
		keyword: string;
		setKeyword: (kw: string) => void;
		keywordsList?: string[];
		/** Admins only: opens the picture editor. */
		onedit?: () => void;
	} = $props();

	let keywordInput = $state('');
	let showKeywordSearch = $state(false);
	let keywordInputEl: HTMLInputElement | null = $state(null);
	let showInfoBar = $state(true);

	// Keyword autocomplete
	let showSuggestions = $state(false);
	let ixSuggestion = $state(-1);
	let suggestions = $derived(getSuggestions(keywordsList, keywordInput));
	let isListOpen = $derived(showSuggestions && suggestions.length > 0);

	const applyKeyword = (kw: string) => {
		keywordInput = kw;
		showSuggestions = false;
		ixSuggestion = -1;
		if (kw.trim()) setKeyword(kw);
		showKeywordSearch = false;
	};

	const onKeywordKeydown = (e: KeyboardEvent) => {
		switch (e.key) {
			case 'ArrowDown':
				if (!isListOpen) return;
				e.preventDefault();
				ixSuggestion = (ixSuggestion + 1) % suggestions.length;
				break;
			case 'ArrowUp':
				if (!isListOpen) return;
				e.preventDefault();
				ixSuggestion = ixSuggestion <= 0 ? suggestions.length - 1 : ixSuggestion - 1;
				break;
			case 'Enter':
				e.preventDefault();
				applyKeyword(isListOpen && ixSuggestion >= 0 ? suggestions[ixSuggestion] : keywordInput);
				break;
			case 'Escape':
				showSuggestions = false;
				ixSuggestion = -1;
				break;
		}
	};

	const getRandomIx = () => {
		if (slideCount <= 1) return ixSlide;
		let ix;
		do {
			ix = Math.floor(Math.random() * slideCount);
		} while (ix === ixSlide);
		return ix;
	};

	let currentSlug = $derived(currentPic ? getSlug(currentPic.fileName) : '');
	let isFirst = $derived(ixSlide <= 0);
	let isLast = $derived(ixSlide >= slideCount - 1);
</script>

{#if keyword}
	<div class="keyword">
		<span>Keyword: {keyword}</span> -
		<a
			aria-label="Clear Keyword"
			href="/curation"
			onclick={(e) => {
				e.preventDefault();
				keywordInput = '';
				setKeyword('');
			}}>Clear</a
		>
	</div>
{/if}

{#if showInfoBar}
	<div class="info-bar">
		{#if currentPic}
			{currentSlug}: {currentPic.keywords.join(',') || '(no keywords)'}
		{:else}
			(no picture)
		{/if}
		{#if onedit && currentPic}
			-
			<a
				href="/admin-pics?pid={currentPic.id}"
				onclick={(e) => {
					e.preventDefault();
					onedit();
				}}>Edit</a
			>
		{/if}
		-
		<a
			href="/curation"
			onclick={(e) => {
				e.preventDefault();
				showInfoBar = false;
			}}>Hide</a
		>
	</div>
{/if}

<div class="stack">
	{#if showKeywordSearch}
		<div
			class="c-menu"
			in:fly={{ y: 20, duration: 200, easing: cubicOut }}
			out:fly={{ y: -20, duration: 200 }}
			onintroend={() => keywordInputEl?.focus()}
		>
			<div class="kw-wrap">
				<input
					type="text"
					class="info"
					placeholder="Search by keyword"
					aria-label="Search by keyword"
					autocomplete="off"
					enterkeyhint="search"
					role="combobox"
					aria-autocomplete="list"
					aria-controls="kw-suggestions"
					aria-expanded={isListOpen}
					aria-activedescendant={ixSuggestion >= 0 ? `kw-suggestion-${ixSuggestion}` : undefined}
					bind:value={keywordInput}
					oninput={() => {
						showSuggestions = true;
						ixSuggestion = -1;
					}}
					onkeydown={onKeywordKeydown}
					onblur={() => (showSuggestions = false)}
					bind:this={keywordInputEl}
				/>
				{#if isListOpen}
					<ul id="kw-suggestions" class="suggestions" role="listbox">
						{#each suggestions as kw, ix (kw)}
							<li
								id="kw-suggestion-{ix}"
								role="option"
								aria-selected={ix === ixSuggestion}
								class:active={ix === ixSuggestion}
								onmousedown={(e) => {
									// mousedown + preventDefault fires before the input's blur
									e.preventDefault();
									applyKeyword(kw);
								}}
								onmouseenter={() => (ixSuggestion = ix)}
							>
								{kw}
							</li>
						{/each}
					</ul>
				{/if}
			</div>
			<button
				class="close-search"
				title="Close Keyword Search"
				aria-label="Close Keyword Search"
				onclick={() => {
					keywordInput = '';
					showKeywordSearch = false;
				}}
			>
				X
			</button>
		</div>
	{:else}
		<div
			class="c-menu"
			in:fly={{ y: 20, duration: 200, easing: cubicOut }}
			out:fly={{ y: -20, duration: 200 }}
		>
			<NavButton buttonType="first" disabled={isFirst} onclick={() => (ixSlide = 0)} />
			<NavButton buttonType="prev" disabled={isFirst} onclick={() => (ixSlide = Math.max(0, ixSlide - 1))} />
			<a
				class="button enlarge"
				href={currentSlug ? `/picture?p=${encodeURIComponent(currentSlug)}` : '/picture'}
				title="Enlarge"
				aria-label="Enlarge">++</a
			>
			<button
				class="search"
				title="Keyword Search"
				aria-label="Keyword Search"
				onclick={() => {
					showKeywordSearch = true;
					keywordInput = '';
				}}
			>
				<svg fill="currentColor" width="20px" height="20px" viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg"
					><path
						d="M17.545 15.467l-3.779-3.779a6.15 6.15 0 0 0 .898-3.21c0-3.417-2.961-6.377-6.378-6.377A6.185 6.185 0 0 0 2.1 8.287c0 3.416 2.961 6.377 6.377 6.377a6.15 6.15 0 0 0 3.115-.844l3.799 3.801a.953.953 0 0 0 1.346 0l.943-.943c.371-.371.236-.84-.135-1.211zM4.004 8.287a4.282 4.282 0 0 1 4.282-4.283c2.366 0 4.474 2.107 4.474 4.474a4.284 4.284 0 0 1-4.283 4.283c-2.366-.001-4.473-2.109-4.473-4.474z"
					/></svg
				>
			</button>
			<button class="random" title="Random" aria-label="Random" onclick={() => (ixSlide = getRandomIx())}>
				??
			</button>
			<NavButton
				buttonType="next"
				disabled={isLast}
				onclick={() => (ixSlide = Math.min(slideCount - 1, ixSlide + 1))}
			/>
			<NavButton buttonType="last" disabled={isLast} onclick={() => (ixSlide = slideCount - 1)} />
		</div>
	{/if}
</div>

<style>
	.stack {
		display: grid;

		& > :global(*) {
			grid-area: 1 / 1;
		}
	}

	.keyword {
		font-size: 0.8rem;
		font-weight: bold;
		text-align: center;
		line-height: 1.5rem;
		margin: 0.25rem auto 0;
	}

	.info-bar {
		font-size: 0.8rem;
		font-weight: bold;
		text-align: center;
		line-height: 1rem;
		margin: 0.25rem auto 0;
	}

	.c-menu {
		display: flex;
		flex-flow: row wrap;
		justify-content: center;
		align-items: center;
		margin: 0.25rem auto;
		text-align: center;

		a,
		button {
			height: 2rem;
			width: 3rem;
			padding: 0;
		}

		.enlarge {
			font-size: 1.7rem;
		}

		.search,
		.close-search {
			margin: 0;
		}

		.random,
		.close-search {
			font-size: 1.2rem;
		}

		input {
			width: 10rem;
			height: 2rem;
			margin: 0.25rem 0.5rem 0.25rem 0;
			padding: 0.25rem;
			font-size: 1rem;
		}
	}

	.kw-wrap {
		position: relative;
	}

	/* Opens upward since the menu sits at the bottom of the page. */
	.suggestions {
		position: absolute;
		bottom: calc(100% - 0.25rem);
		left: 0;
		width: 10rem;
		max-height: 15rem;
		overflow-y: auto;
		margin: 0;
		padding: 0;
		list-style: none;
		text-align: left;
		background: var(--light-background);
		border: 1px solid var(--main-color);
		border-radius: 0.25rem;
		box-shadow: 0 -2px 6px rgba(0, 0, 0, 0.2);
		z-index: 20;

		li {
			padding: 0.25rem 0.5rem;
			cursor: pointer;
			color: var(--body-text);

			&.active {
				background: var(--main-color);
				color: white;
			}
		}
	}
</style>
