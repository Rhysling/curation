<script lang="ts">
	let { src, alt, onclose }: { src: string; alt: string; onclose: () => void } = $props();

	let scale = $state(1);
	let offsetX = $state(0);
	let offsetY = $state(0);
	let isDragging = $state(false);
	let dragStartX = 0;
	let dragStartY = 0;

	const setScale = (s: number) => {
		scale = Math.max(1, s);
		offsetX = 0;
		offsetY = 0;
	};

	// Pointer events cover mouse, touch and pen; touch-action: none (CSS) stops the page panning.
	const onPointerDown = (e: PointerEvent) => {
		isDragging = true;
		dragStartX = e.clientX - offsetX;
		dragStartY = e.clientY - offsetY;
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
		e.preventDefault();
	};

	const onPointerMove = (e: PointerEvent) => {
		if (!isDragging) return;
		offsetX = e.clientX - dragStartX;
		offsetY = e.clientY - dragStartY;
	};

	const endDrag = () => (isDragging = false);

	const onKeydown = (e: KeyboardEvent) => {
		if (e.key === 'Escape') onclose();
	};
</script>

<svelte:window onkeydown={onKeydown} />

<!-- svelte-ignore a11y_click_events_have_key_events -->
<div
	class="overlay"
	role="dialog"
	aria-modal="true"
	aria-label="Zoomed picture"
	tabindex="-1"
	onclick={(e) => {
		if (e.target === e.currentTarget) onclose();
	}}
>
	<div class="controls">
		<button onclick={() => setScale(scale + 1)} title="Enlarge" aria-label="Enlarge">
			<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
				<path
					d="M14 10L20 4M20 4H15.5M20 4V8.5M4 4L10 10M4 4V8.5M4 4H8.5M14 14L20 20M20 20V15.5M20 20H15.5M10 14L4 20M4 20H8.5M4 20L4 15.5"
					stroke="#000000"
					stroke-width="2"
					stroke-linecap="round"
					stroke-linejoin="round"
				/>
			</svg>
		</button>
		<button onclick={() => setScale(scale - 1)} title="Shrink" aria-label="Shrink" disabled={scale <= 1}>
			<svg
				xmlns="http://www.w3.org/2000/svg"
				viewBox="0 0 24 24"
				fill="none"
				stroke="#000000"
				stroke-width="2"
				stroke-linecap="round"
				stroke-linejoin="round"
			>
				<path d="M15 15l6 6m-6-6v4.8m0-4.8h4.8" />
				<path d="M9 19.8V15m0 0H4.2M9 15l-6 6" />
				<path d="M15 4.2V9m0 0h4.8M15 9l6-6" />
				<path d="M9 4.2V9m0 0H4.2M9 9L3 3" />
			</svg>
		</button>
		<button onclick={onclose} title="Close" aria-label="Close">
			<svg viewBox="0 0 1024 1024" xmlns="http://www.w3.org/2000/svg">
				<path
					fill="#000000"
					d="M195.2 195.2a64 64 0 0 1 90.496 0L512 421.504 738.304 195.2a64 64 0 0 1 90.496 90.496L602.496 512 828.8 738.304a64 64 0 0 1-90.496 90.496L512 602.496 285.696 828.8a64 64 0 0 1-90.496-90.496L421.504 512 195.2 285.696a64 64 0 0 1 0-90.496z"
				/>
			</svg>
		</button>
	</div>
	<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
	<img
		{src}
		{alt}
		class:dragging={isDragging}
		style:transform="translate({offsetX}px, {offsetY}px) scale({scale})"
		onpointerdown={onPointerDown}
		onpointermove={onPointerMove}
		onpointerup={endDrag}
		onpointercancel={endDrag}
		draggable="false"
	/>
</div>

<style>
	.overlay {
		position: fixed;
		inset: 0;
		background: rgba(0, 0, 0, 0.88);
		display: flex;
		align-items: center;
		justify-content: center;
		z-index: 1000;
		overflow: hidden;
		outline: none;
	}

	.controls {
		position: absolute;
		top: 0.75rem;
		right: 0.75rem;
		display: flex;
		gap: 0.5rem;
		z-index: 1001;

		button {
			width: 2.75rem;
			height: 2.75rem;
			margin: 0;
			padding: 0;
			border: none;
			border-radius: 0.5rem;
			background: rgba(255, 255, 255, 0.9);
			color: #222;
			display: flex;
			align-items: center;
			justify-content: center;
			transition: background 0.15s;

			&:hover {
				background: white;
			}

			&:disabled {
				opacity: 0.5;
				cursor: not-allowed;
				outline: none;
			}

			svg {
				width: 2rem;
				height: 2rem;
			}
		}
	}

	img {
		max-width: 90vw;
		max-height: 85vh;
		object-fit: contain;
		cursor: grab;
		user-select: none;
		touch-action: none;
		transition: transform 0.2s ease;

		&.dragging {
			cursor: grabbing;
			transition: none;
		}
	}
</style>
