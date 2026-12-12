import { describe, expect, it } from 'vitest';
import type { PublicPicture } from '#lib/pictures.ts';
import { buildRss } from './rss.ts';

const pic = (over: Partial<PublicPicture>): PublicPicture => ({
	id: 1,
	fileName: 'popeye.jpg',
	seq: 10,
	ts: 1_796_568_720, // Sun, 06 Dec 2026 14:52:00 GMT
	title: null,
	description: null,
	keywords: [],
	link: null,
	...over
});

const ORIGIN = 'https://polson.com';

describe('buildRss', () => {
	it('keeps the old feed item shape so subscribers see no change', () => {
		const xml = buildRss(ORIGIN, [pic({})]);
		expect(xml).toContain(
			'<item><title>popeye</title><link>https://polson.com/curation?p=popeye</link>' +
				'<guid isPermaLink="true">https://polson.com/curation?p=popeye</guid>' +
				'<pubDate>Sun, 06 Dec 2026 14:52:00 GMT</pubDate>' +
				'<description><![CDATA[<a href="https://polson.com/curation?p=popeye" target="_blank">' +
				'<img src="https://polson.com/pics/popeye.jpg" alt="popeye" /></a>]]></description></item>'
		);
	});

	it('adds summary, source link and categories', () => {
		const xml = buildRss(ORIGIN, [
			pic({ title: 'T', description: 'D', link: 'https://x.com/a', keywords: ['video', 'music'] })
		]);
		expect(xml).toContain('<p>D</p><p><a href="https://x.com/a" target="_blank">The source...</a></p>]]>');
		expect(xml).toContain('<category>video</category><category>music</category>');
	});

	it('leaves out a description equal to the title', () => {
		expect(buildRss(ORIGIN, [pic({ title: 'Same', description: 'Same' })])).not.toContain('<p>Same</p>');
	});

	it('escapes text exactly once', () => {
		const xml = buildRss(ORIGIN, [pic({ title: 'Tom & Jerry', description: '<b>x</b> ]]> y', keywords: ['a&b'] })]);
		expect(xml).toContain('<title>Tom &amp; Jerry</title>');
		expect(xml).not.toContain('&amp;amp;');
		expect(xml).toContain('<p>&lt;b&gt;x&lt;/b&gt; ]]&gt; y</p>');
		expect(xml).toContain('<category>a&amp;b</category>');
	});

	it('declares the channel with a self link', () => {
		const xml = buildRss(ORIGIN, [], new Date(0));
		expect(xml.startsWith('<?xml version="1.0" encoding="utf-8"?>\n<rss version="2.0"')).toBe(true);
		expect(xml).toContain('<atom:link href="https://polson.com/api/pictures/Rss" rel="self"');
		expect(xml).toContain('<lastBuildDate>Thu, 01 Jan 1970 00:00:00 GMT</lastBuildDate>');
	});
});
