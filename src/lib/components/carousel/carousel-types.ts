import type { Snippet } from 'svelte';

export interface CarouselProps<T> {
	slides?: T[];
	/** Current slide; bindable. Clamped to the slide range. */
	index?: number;
	containerClass?: string;
	slideClass?: string;
}

export interface CarouselSnippets<T> {
	slide: Snippet<[{ slide: T; index: number }]>;
	prev?: Snippet<[{ canScrollPrev: boolean; prev: () => void }]>;
	next?: Snippet<[{ canScrollNext: boolean; next: () => void }]>;
}
