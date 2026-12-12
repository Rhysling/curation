<script lang="ts">
	import * as api from '#lib/admin/api.ts';
	import { fmtDuration, fmtInt, fmtPct, fmtRatio } from '#lib/traffic/format.ts';
	import type { TrafficInterval, TrafficPoint, TrafficRange, TrafficSummary } from '#lib/traffic/types.ts';
	import LineChart from './LineChart.svelte';
	import StatTile from './StatTile.svelte';

	let { range, interval }: { range: TrafficRange; interval: TrafficInterval } = $props();

	// Brand blue + orange: distinct under color-vision deficiencies, ≥ 3:1 on white.
	const SERIES = [
		{ key: 'visitors', label: 'Visitors', color: '#006ba6' },
		{ key: 'pageviews', label: 'Pageviews', color: '#d9730d' }
	];

	let summary: TrafficSummary | undefined = $state();
	let points: TrafficPoint[] | undefined = $state();
	let loadError = $state('');
	let liveVisitors: number | undefined = $state();
	let loadToken = 0;

	const load = async (r: TrafficRange, iv: TrafficInterval) => {
		const token = ++loadToken;
		summary = undefined;
		points = undefined;
		loadError = '';
		try {
			const [s, p] = await Promise.all([api.getTrafficSummary(r), api.getTrafficTimeSeries(r, iv)]);
			if (token !== loadToken) return; // a newer range won
			summary = s;
			points = p;
		} catch (e) {
			if (token === loadToken) loadError = e instanceof Error ? e.message : String(e);
		}
	};

	$effect(() => {
		load(range, interval);
	});

	// "Now" refreshes once a minute while the tab is open; failures stay quiet.
	$effect(() => {
		const refresh = () =>
			api.getTrafficRealtime().then(
				(r) => (liveVisitors = r.visitors),
				() => {}
			);
		refresh();
		const timer = setInterval(refresh, 60_000);
		return () => clearInterval(timer);
	});

	let cur = $derived(summary?.current);
	let prev = $derived(summary?.previous);
	let hasData = $derived(!!points && points.some((p) => p.pageviews > 0));
</script>

<div class="overview">
	<div class="tiles">
		<StatTile
			label="Visitors"
			value={fmtInt(cur?.visitors)}
			current={cur?.visitors}
			previous={prev?.visitors}
			hint="Unique visitors per day, summed: the cookieless ID resets daily, so a person who returns on another day counts again."
		/>
		<StatTile label="Visits" value={fmtInt(cur?.visits)} current={cur?.visits} previous={prev?.visits} />
		<StatTile label="Pageviews" value={fmtInt(cur?.pageviews)} current={cur?.pageviews} previous={prev?.pageviews} />
		<StatTile
			label="Views / visit"
			value={fmtRatio(cur?.pageviews, cur?.visits)}
			current={cur && cur.visits ? cur.pageviews / cur.visits : undefined}
			previous={prev && prev.visits ? prev.pageviews / prev.visits : undefined}
		/>
		<StatTile
			label="Bounce rate"
			value={fmtPct(cur?.bounceRate)}
			current={cur?.bounceRate}
			previous={prev?.bounceRate}
			higherIsBetter={false}
			hint="Visits with only one pageview"
		/>
		<StatTile label="Avg visit" value={fmtDuration(cur?.avgVisitMs)} current={cur?.avgVisitMs} previous={prev?.avgVisitMs} />
		<div class="live" title="Visitors in the last 5 minutes">
			<span class="dot"></span>
			<span><b data-testid="live-visitors">{fmtInt(liveVisitors)}</b> now</span>
		</div>
	</div>

	<div class="chart-box">
		{#if loadError}
			<div class="empty error" role="alert">{loadError}</div>
		{:else if points === undefined}
			<div class="empty">Loading…</div>
		{:else if !hasData}
			<div class="empty">No data for this range</div>
		{:else}
			<LineChart {points} series={SERIES} {interval} />
		{/if}
	</div>
</div>

<style>
	.overview {
		max-width: 1000px;
		margin: 1rem auto;
	}

	.tiles {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
		gap: 0.75rem;
	}

	.live {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.4rem;
		font-size: 0.9rem;
		border: 1px dashed var(--main-color);
		border-radius: 0.5rem;
		background: var(--light-background);

		.dot {
			width: 8px;
			height: 8px;
			border-radius: 50%;
			background: var(--color-success);
		}
	}

	.chart-box {
		margin-top: 0.75rem;
		background: var(--light-background);
		border: 1px solid var(--main-color);
		border-radius: 0.5rem;
		padding: 0.75rem;
	}

	.empty {
		color: #767676;
		text-align: center;
		padding: 3rem 0;

		&.error {
			color: var(--color-error-text);
		}
	}
</style>
