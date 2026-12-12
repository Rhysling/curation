<script lang="ts">
	// "Displayed in Curation Order • Show Newest First" line for the admin lists (not saved).
	let { isNewestFirst = $bindable(false) }: { isNewestFirst: boolean } = $props();
</script>

<span>{isNewestFirst ? 'Displayed Newest First' : 'Displayed in Curation Order'}</span>
<span class="dot">&#8226;</span>
<a
	href="?{isNewestFirst ? '' : 'newest=true'}"
	onclick={(e) => {
		e.preventDefault();
		isNewestFirst = !isNewestFirst;
	}}>{isNewestFirst ? 'Show in Curation Order' : 'Show Newest First'}</a
>

<style>
	span {
		font-weight: bold;
	}

	span,
	a {
		display: inline-block;
	}

	@media (max-width: 700px) {
		span,
		a {
			display: block;
			margin: 0 auto;
		}

		span.dot {
			display: none;
		}
	}
</style>
