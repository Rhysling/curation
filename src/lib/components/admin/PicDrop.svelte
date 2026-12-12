<script lang="ts">
	import { IMAGE_EXTENSIONS } from '#lib/pictures.ts';

	// Drop zone / file picker for a picture's image (replaces svelte-file-dropzone).
	let { onfile }: { onfile: (file: File) => void } = $props();

	let isOver = $state(false);
	let input: HTMLInputElement | undefined = $state();

	const accept = IMAGE_EXTENSIONS.join(',');

	const take = (files: FileList | null | undefined) => {
		const file = files?.[0];
		if (!file) return;
		if (!IMAGE_EXTENSIONS.some((ext) => file.name.toLowerCase().endsWith(ext))) {
			alert('Can only take gif/jpeg/jpg/png files.');
			return;
		}
		onfile(file);
	};
</script>

<label
	class="drop"
	class:over={isOver}
	ondragenter={(e) => {
		e.preventDefault();
		isOver = true;
	}}
	ondragover={(e) => e.preventDefault()}
	ondragleave={() => (isOver = false)}
	ondrop={(e) => {
		e.preventDefault();
		isOver = false;
		take(e.dataTransfer?.files);
	}}
>
	<input
		bind:this={input}
		type="file"
		{accept}
		data-testid="pic-file"
		onchange={() => {
			take(input?.files);
			if (input) input.value = '';
		}}
	/>
	<span>Drop new picture here or click to search for file.</span>
</label>

<style>
	.drop {
		position: relative;
		display: flex;
		align-items: center;
		box-sizing: border-box;
		max-width: 150px;
		aspect-ratio: 1 / 1;
		margin: 0;
		padding: 0.65rem;
		font-size: 0.9rem;
		font-weight: bold;
		line-height: 1.4;
		text-align: center;
		color: var(--main-darker);
		background-color: rgba(255, 255, 255, 0.8);
		border: 2px solid var(--main-color);
		cursor: pointer;

		&:hover,
		&.over,
		&:focus-within {
			box-shadow: 0 0 6px 6px var(--main-color) inset;
		}
	}

	/* Visually hidden but focusable, so the zone works from the keyboard too. */
	input {
		position: absolute;
		width: 1px;
		height: 1px;
		opacity: 0;
		overflow: hidden;
	}
</style>
