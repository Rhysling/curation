<script lang="ts">
	const yr = new Date().getFullYear();
</script>

<footer>
	&copy;1885-{yr}
	<a href="/">Polson Company</a>
	|
	<a href="/api/pictures/Rss" target="_blank" rel="noopener noreferrer">RSS</a>
</footer>

<style>
	footer {
		line-height: 1.2em;
		padding: 0.5rem 0;
		font-size: 0.9rem;
		color: var(--light-text);
		background-color: var(--dark-color);
		text-align: center;
	}

	a {
		color: var(--main-lightest);
		text-decoration: none;
		font-size: 0.9rem;

		&:visited {
			color: var(--main-lightest);
		}

		&:hover,
		&:focus {
			color: hsl(from var(--main-lightest) h s calc(l + 15));
			text-decoration: none;
		}
	}

	@media (max-width: 700px) {
		footer,
		a {
			font-size: 0.8rem;
		}
	}
</style>
