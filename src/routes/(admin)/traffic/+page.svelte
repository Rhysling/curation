<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import Tabs from '#lib/components/admin/Tabs.svelte';
	import Menu from '#lib/components/Menu.svelte';
	import TrafficBreakdownTab from '#lib/components/traffic/TrafficBreakdownTab.svelte';
	import TrafficOverviewTab from '#lib/components/traffic/TrafficOverviewTab.svelte';
	import { pageTitle } from '#lib/nav.ts';
	import { computeRange, DEFAULT_RANGE, intervalFor, RANGES, type BreakdownSection } from '#lib/traffic/format.ts';
	import type { TrafficRangeKey } from '#lib/traffic/types.ts';

	const tabs = [
		{ key: 'overview', label: 'Overview' },
		{ key: 'content', label: 'Content' },
		{ key: 'sources', label: 'Sources' },
		{ key: 'audience', label: 'Audience' }
	] as const;

	type TabKey = (typeof tabs)[number]['key'];

	// Tab and range live in the URL (?tab=, ?range=), so refresh, bookmarks and Back keep them.
	let activeTab: TabKey = $derived(tabs.find((t) => t.key === page.url.searchParams.get('tab'))?.key ?? 'overview');
	let rangeKey: TrafficRangeKey = $derived(
		RANGES.find((r) => r.key === page.url.searchParams.get('range'))?.key ?? DEFAULT_RANGE
	);

	// Bumped by the refresh button so the range is recomputed up to "now".
	let refreshCount = $state(0);
	let range = $derived.by(() => {
		void refreshCount;
		return computeRange(rangeKey);
	});
	let interval = $derived(intervalFor(rangeKey));

	const setParam = (key: string, value: string | undefined) => {
		const url = new URL(page.url.href);
		if (value) url.searchParams.set(key, value);
		else url.searchParams.delete(key);
		goto(url, { replace: true, reset: false });
	};

	const direct = (k: string) => (k && k !== '(direct)' ? k : 'Direct / none');

	const sections: Record<Exclude<TabKey, 'overview'>, BreakdownSection[]> = {
		content: [
			{ dimension: 'page', title: 'Top pages', keyLabel: 'Path' },
			{ dimension: 'entry', title: 'Entry pages', keyLabel: 'Path' },
			{ dimension: 'picture', title: 'Top pictures', keyLabel: 'Slug' },
			{ dimension: 'keyword', title: 'Keywords', keyLabel: 'From links' }
		],
		sources: [
			{ dimension: 'referrer', title: 'Referrers', keyLabel: 'Site', formatKey: direct },
			{ dimension: 'utmSource', title: 'UTM source' },
			{ dimension: 'utmMedium', title: 'UTM medium' },
			{ dimension: 'utmCampaign', title: 'UTM campaign' }
		],
		audience: [
			{ dimension: 'device', title: 'Devices' },
			{ dimension: 'browser', title: 'Browsers' },
			{ dimension: 'os', title: 'Operating systems' },
			{ dimension: 'screen', title: 'Screen widths', keyLabel: 'px' },
			{ dimension: 'lang', title: 'Languages' },
			{ dimension: 'country', title: 'Countries', hideIfEmpty: true }
		]
	};
</script>

<svelte:head>
	<title>{pageTitle('Traffic')}</title>
</svelte:head>

<div class="traffic-page">
	<h1 class="title">Traffic</h1>

	<div class="range-bar">
		<label>
			Range
			<select
				value={rangeKey}
				onchange={(e) => {
					const key = e.currentTarget.value;
					setParam('range', key === DEFAULT_RANGE ? undefined : key);
				}}
			>
				{#each RANGES as r (r.key)}
					<option value={r.key}>Last {r.label}</option>
				{/each}
			</select>
		</label>
		<button class="refresh" title="Refresh" aria-label="Refresh" onclick={() => refreshCount++}>↻</button>
	</div>

	<Tabs {tabs} active={activeTab} onselect={(key) => setParam('tab', key === 'overview' ? undefined : key)} />

	<div class="tab-panel" id="tab-panel" role="tabpanel" aria-labelledby="tab-{activeTab}">
		{#if activeTab === 'overview'}
			<TrafficOverviewTab {range} {interval} />
		{:else}
			{#key activeTab}
				<TrafficBreakdownTab {range} sections={sections[activeTab]} />
			{/key}
		{/if}
	</div>

	<div class="menu-wrap">
		<Menu />
	</div>
</div>

<style>
	/* Same frame as Admin: title, controls, tabs and menu stay put while the panel scrolls. */
	.traffic-page {
		display: flex;
		flex-direction: column;
		height: 100%;
		min-height: 0;
	}

	.title {
		font-size: 2rem;
		font-weight: bold;
		text-align: center;
		margin: 1rem auto 0.5rem;
		flex: none;
	}

	.range-bar {
		display: flex;
		justify-content: center;
		align-items: center;
		gap: 0.5rem;
		margin-bottom: 0.75rem;
		font-size: 0.85rem;
		flex: none;

		label {
			display: inline-block;
			color: inherit;
		}

		select {
			margin: 0 0 0 0.35rem;
		}

		.refresh {
			margin: 0;
			padding: 0.1rem 0.5rem;
		}
	}

	.tab-panel {
		flex: 1 1 auto;
		min-height: 0;
		overflow-y: auto;
		width: 100%;
		padding: 0 0.5rem;
	}

	.menu-wrap {
		flex: none;
	}
</style>
