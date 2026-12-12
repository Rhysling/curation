/** Users and pictures seeded into the throwaway e2e database. Test-only credentials. */
export const testUsers = {
	admin: { email: 'admin@test.local', fullName: 'Test Admin', pw: 'admin-pw-123', isAdmin: true, isDisabled: false },
	user: { email: 'user@test.local', fullName: 'Test User', pw: 'user-pw-123', isAdmin: false, isDisabled: false },
	disabled: { email: 'off@test.local', fullName: 'Off User', pw: 'off-pw-123', isAdmin: false, isDisabled: true }
};

export type TestPicture = {
	fileName: string;
	seq: number;
	ts: number;
	title?: string;
	description?: string;
	keywords?: string[];
	link?: string;
	isRss?: boolean;
	isDeleted?: boolean;
	isMissing?: boolean;
	/** Image size; no file is written when omitted (isMissing pictures). */
	size?: [width: number, height: number];
	color?: string;
};

/** Curation order (seq): cuisine, cuisine-popularity, alpha-beta, zebra. Newest (ts): zebra first. */
export const testPictures: TestPicture[] = [
	{ fileName: 'cuisine.png', seq: 100, ts: 1_700_000_100, title: 'Plain Cuisine', keywords: ['food'], isRss: true, size: [1600, 1000], color: '#c33' },
	{ fileName: 'cuisine-popularity.png', seq: 110, ts: 1_700_000_200, title: 'Popular Dishes', description: 'A chart & more', keywords: ['charts'], isRss: true, size: [800, 600], color: '#3c3' },
	{ fileName: 'alpha-beta.jpg', seq: 120, ts: 1_700_000_050, link: 'https://example.com/source', isRss: false, size: [300, 300], color: '#33c' },
	{ fileName: 'zebra.png', seq: 130, ts: 1_700_000_900, title: 'Zebra Stripes', keywords: ['animals'], isRss: true, size: [640, 480], color: '#999' },
	{ fileName: 'gone.png', seq: 105, ts: 1_700_000_999, title: 'Deleted One', isDeleted: true, isRss: true, size: [100, 100], color: '#000' },
	{ fileName: 'missing.png', seq: 106, ts: 1_700_000_998, title: 'Missing File', isMissing: true }
];
