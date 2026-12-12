<script lang="ts">
	import * as api from '#lib/admin/api.ts';
	import { getKeywordsSummary, type KeywordSummary } from '#lib/keywords.ts';

	let summary: KeywordSummary[] = $state([]);
	let keywordAscending = true; // getKeywordsSummary sorts by keyword already
	let anyCountDescending = false;

	/** Keywords of the public pictures (what visitors can search). */
	const load = async () => {
		const res = await api.tryAdmin(api.getPictures);
		if (!res) return;
		summary = getKeywordsSummary(res.value.filter((p) => !p.isDeleted && !p.isMissing));
		keywordAscending = true;
		anyCountDescending = false;
	};

	const sortByKeyword = () => {
		keywordAscending = !keywordAscending;
		const dir = keywordAscending ? 1 : -1;
		summary = summary.toSorted((a, b) => dir * a.keyword.localeCompare(b.keyword));
	};

	const sortByAnyCount = () => {
		anyCountDescending = !anyCountDescending;
		const dir = anyCountDescending ? -1 : 1;
		summary = summary.toSorted((a, b) => dir * (a.anyCount - b.anyCount) || a.keyword.localeCompare(b.keyword));
	};
</script>

<div class="keyword-list">
	<div class="top-bar">
		<span>Keyword List</span>
		<button onclick={load}>Load</button>
		<button onclick={() => (summary = [])}>Clear</button>
	</div>

	{#if summary.length === 0}
		<div>No pics loaded</div>
	{:else}
		<div class="keyword-grid">
			<div class="right header">Ix</div>
			<div class="header"><button class="link" onclick={sortByKeyword}>Keyword</button></div>
			<div class="right header">FN<br />Count</div>
			<div class="right header">Title<br />Count</div>
			<div class="right header">KW<br />Count</div>
			<div class="right header"><button class="link" onclick={sortByAnyCount}>Any<br />Count</button></div>
			{#each summary as kws, ix (kws.keyword)}
				<div class="right">{ix}</div>
				<div>{kws.keyword}</div>
				<div class="right">{kws.fileNameCount}</div>
				<div class="right">{kws.titleCount}</div>
				<div class="right">{kws.kwMatchCount}</div>
				<div class="right">{kws.anyCount}</div>
			{/each}
		</div>
	{/if}
</div>

<style>
	.keyword-list {
		max-width: 600px;
		margin: 1rem auto;
		border: 3px solid var(--main-color);
		border-radius: 0.5rem;
		padding: 0.5rem;

		.top-bar {
			text-align: center;
			margin-bottom: 0.5rem;

			span {
				font-size: 1.5rem;
				font-weight: bold;
				padding: 0 0.5rem 0 0;
			}
		}

		/* No own scroll area: the Admin page's tab panel scrolls, and the sticky header sticks to it. */
		.keyword-grid {
			display: grid;
			grid-template-columns: 0.5fr 4fr 1fr 1fr 1fr 1fr;
			gap: 0.5rem;

			> div {
				padding: 0 0.2rem 0 0;
			}

			.header {
				font-weight: bold;
				line-height: 1rem;
				position: sticky;
				top: 0;
				z-index: 1;
				background: white;
			}

			.right {
				text-align: right;
			}
		}
	}

	/* Sort headers: buttons that look like links. */
	button.link {
		all: unset;
		color: var(--main-color);
		cursor: pointer;
		text-align: inherit;

		&:hover {
			color: var(--main-darker);
			text-decoration: underline;
		}

		&:focus-visible {
			outline: 2px solid var(--main-color);
		}
	}
</style>
