<script lang="ts">
	// A grid of ranked breakdowns, one per section: the Content, Sources and Audience tabs.
	import * as api from '#lib/admin/api.ts';
	import type { BreakdownSection } from '#lib/traffic/format.ts';
	import type { TrafficBreakdownRow, TrafficDimension, TrafficRange } from '#lib/traffic/types.ts';
	import BarList from './BarList.svelte';

	let { range, sections }: { range: TrafficRange; sections: BreakdownSection[] } = $props();

	let data: Partial<Record<TrafficDimension, TrafficBreakdownRow[]>> = $state({});
	let loadError = $state('');
	let loadToken = 0;

	const load = async (r: TrafficRange, list: BreakdownSection[]) => {
		const token = ++loadToken;
		data = {};
		loadError = '';
		const results = await Promise.allSettled(list.map((s) => api.getTrafficBreakdown(r, s.dimension)));
		if (token !== loadToken) return; // a newer range won

		const next: typeof data = {};
		list.forEach((s, i) => {
			const res = results[i];
			next[s.dimension] = res.status === 'fulfilled' ? res.value : [];
		});
		data = next;
		const failed = results.find((r) => r.status === 'rejected');
		if (failed) loadError = failed.reason instanceof Error ? failed.reason.message : 'Failed to load some traffic data.';
	};

	$effect(() => {
		load(range, sections);
	});

	let visible = $derived(sections.filter((s) => !s.hideIfEmpty || data[s.dimension] === undefined || data[s.dimension]!.length > 0));
</script>

{#if loadError}
	<div class="error" role="alert">{loadError}</div>
{/if}
<div class="grid">
	{#each visible as s (s.dimension)}
		<BarList title={s.title} keyLabel={s.keyLabel} formatKey={s.formatKey} rows={data[s.dimension]} />
	{/each}
</div>

<style>
	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
		gap: 0.75rem;
		max-width: 1000px;
		margin: 1rem auto;

		@media (max-width: 700px) {
			grid-template-columns: 1fr;
		}
	}

	.error {
		text-align: center;
		margin-top: 0.5rem;
		color: var(--color-error-text);
	}
</style>
