<script lang="ts" generics="Slide">
	import { cubicOut } from 'svelte/easing';
	import type { CarouselProps, CarouselSnippets } from './carousel-types.ts';

	let {
		slides = [],
		index = $bindable(0),
		containerClass = '',
		slideClass = '',
		slide: slideSnippet,
		prev: prevSnippet,
		next: nextSnippet
	}: CarouselProps<Slide> & CarouselSnippets<Slide> = $props();

	let direction = $state(1);
	let lastIx = 0;
	let stage: HTMLElement | undefined = $state();

	let dragStartX = 0;
	let dragging = false;

	// Clamped so a shrunken `slides` never renders an out-of-range slide.
	const ix = $derived(Math.max(0, Math.min(index, slides.length - 1)));

	// Slide direction follows the index change, however it was made (buttons, swipe, keys, parent).
	$effect.pre(() => {
		direction = ix >= lastIx ? 1 : -1;
		lastIx = ix;
	});

	export const next = () => {
		if (ix < slides.length - 1) index = ix + 1;
	};

	export const prev = () => {
		if (ix > 0) index = ix - 1;
	};

	export const goTo = (i: number) => {
		index = Math.max(0, Math.min(slides.length - 1, i));
	};

	const canScrollNext = $derived(ix < slides.length - 1);
	const canScrollPrev = $derived(ix > 0);

	// Entering slide: translate in from off-screen, stays in normal flow to provide height.
	function slideIn(node: HTMLElement, { dir }: { dir: number }) {
		const w = stage?.clientWidth ?? node.clientWidth ?? 800;
		return {
			duration: 280,
			easing: cubicOut,
			css: (_t: number, u: number) => `transform: translateX(${dir * u * w}px)`
		};
	}

	// Exiting slide: translate out, switched to absolute so it doesn't affect layout height.
	function slideOut(node: HTMLElement, { dir }: { dir: number }) {
		const w = stage?.clientWidth ?? node.clientWidth ?? 800;
		return {
			duration: 280,
			easing: cubicOut,
			css: (_t: number, u: number) => `
				position: absolute;
				inset: 0;
				transform: translateX(${dir * u * w}px);
			`
		};
	}

	const onPointerDown = (e: PointerEvent) => {
		if ((e.target as HTMLElement).closest('a')) return;
		dragStartX = e.clientX;
		dragging = true;
	};

	// Capture only once a swipe has really started, so a plain click still reaches the slide content.
	const onPointerMove = (e: PointerEvent) => {
		const el = e.currentTarget as HTMLElement;
		if (dragging && !el.hasPointerCapture(e.pointerId) && Math.abs(e.clientX - dragStartX) > 10)
			el.setPointerCapture(e.pointerId);
	};

	const onPointerUp = (e: PointerEvent) => {
		if (!dragging) return;
		dragging = false;
		const delta = e.clientX - dragStartX;
		if (Math.abs(delta) > 50) {
			if (delta < 0) next();
			else prev();
		}
	};

	const onKeydown = (e: KeyboardEvent) => {
		// Leave arrow keys alone while the user is typing in a form field or a dialog is open.
		const target = e.target as HTMLElement | null;
		if (target?.closest('input, textarea, select, [contenteditable], [role="dialog"]')) return;

		if (e.key === 'ArrowRight') {
			e.preventDefault();
			next();
		}
		if (e.key === 'ArrowLeft') {
			e.preventDefault();
			prev();
		}
	};
</script>

<svelte:window onkeydown={onKeydown} />

{#if slides.length > 0}
	<div class="c2-root {containerClass}" aria-roledescription="carousel">
		<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
		<div
			class="c2-stage"
			bind:this={stage}
			onpointerdown={onPointerDown}
			onpointermove={onPointerMove}
			onpointerup={onPointerUp}
			onpointercancel={() => {
				dragging = false;
			}}
			role="region"
			aria-label="Slide {ix + 1} of {slides.length}"
		>
			{#key ix}
				<div
					class="c2-slide {slideClass}"
					aria-roledescription="slide"
					in:slideIn={{ dir: direction }}
					out:slideOut={{ dir: -direction }}
				>
					{@render slideSnippet({ slide: slides[ix], index: ix })}
				</div>
			{/key}
		</div>

		{@render prevSnippet?.({ canScrollPrev, prev })}
		{@render nextSnippet?.({ canScrollNext, next })}
	</div>
{/if}

<style>
	.c2-root {
		position: relative;
		container-type: inline-size;
		display: flex;
		flex-direction: column;
	}

	.c2-stage {
		position: relative;
		overflow: hidden;
		cursor: grab;
		touch-action: pan-y;
		user-select: none;
		width: 100%;
		display: flex;
		flex-direction: column;
		flex: 1 1 auto;
		min-height: 0;

		&:active {
			cursor: grabbing;
		}
	}

	.c2-slide {
		width: 100%;
		display: flex;
		flex-direction: column;
		flex: 1 1 auto;
		min-height: 0;
		will-change: transform;
	}
</style>
