import { describe, expect, it } from 'vitest';
import { isValidPicFileName } from './pic-files.ts';

describe('isValidPicFileName', () => {
	it('accepts plain image names', () => {
		for (const n of ['a.jpg', 'A B.PNG', 'x.jpeg', 'anim.gif', 'dots.in.name.png']) expect(isValidPicFileName(n), n).toBe(true);
	});

	it('rejects paths, hidden files and other types', () => {
		for (const n of ['', '../x.png', 'a/b.png', 'a\\b.png', '.x.png', 'x.svg', 'x.png.exe', 'curation.db', 'x\0.png'])
			expect(isValidPicFileName(n), n).toBe(false);
	});
});
