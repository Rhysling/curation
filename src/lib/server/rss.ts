import { RSS_PATH } from '#lib/legacy-paths.ts';
import { getSlug, picUrl, type PublicPicture } from '#lib/pictures.ts';

/*
	RSS 2.0 feed, matching the .NET back end's feed so existing subscribers see no change:
	item <link>/<guid> stay `<origin>/curation?p=<slug>`, images stay `<origin>/pics/<file>`.
	Differences (fixes): text is escaped exactly once (the old feed double-escaped titles and
	didn't escape descriptions or links), and the channel has an atom:link self reference.
*/

const xml = (s: string): string =>
	s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');

/** HTML for inside the CDATA description; "]]>" can't appear in CDATA. */
const html = (s: string): string => xml(s).replace(/]]>/g, ']]&gt;');

const rfc822 = (unixSeconds: number): string => new Date(unixSeconds * 1000).toUTCString();

export const buildRss = (origin: string, pics: PublicPicture[], now = new Date()): string => {
	const items = pics.map((pic) => {
		const slug = getSlug(pic.fileName);
		const pageUrl = `${origin}/curation?p=${encodeURIComponent(slug)}`;
		const imgUrl = `${origin}${picUrl(pic.fileName)}`;
		const title = pic.title?.trim() ? pic.title : slug;
		const summary = pic.description?.trim() && pic.description !== title ? pic.description : null;

		let body = `<a href="${html(pageUrl)}" target="_blank"><img src="${html(imgUrl)}" alt="${html(title)}" /></a>`;
		if (summary) body += `<p>${html(summary)}</p>`;
		if (pic.link?.trim()) body += `<p><a href="${html(pic.link)}" target="_blank">The source...</a></p>`;

		const categories = pic.keywords.map((kw) => `<category>${xml(kw)}</category>`).join('');

		return (
			`<item><title>${xml(title)}</title><link>${xml(pageUrl)}</link>` +
			`<guid isPermaLink="true">${xml(pageUrl)}</guid><pubDate>${rfc822(pic.ts)}</pubDate>` +
			`<description><![CDATA[${body}]]></description>${categories}</item>`
		);
	});

	return (
		'<?xml version="1.0" encoding="utf-8"?>\n' +
		'<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel>' +
		'<title>Polson Pictures</title>' +
		`<link>${xml(origin)}</link>` +
		`<atom:link href="${xml(origin + RSS_PATH)}" rel="self" type="application/rss+xml" />` +
		'<description>Latest pictures from the Polson curated collection.</description>' +
		'<language>en-us</language>' +
		`<lastBuildDate>${now.toUTCString()}</lastBuildDate>` +
		items.join('') +
		'</channel></rss>'
	);
};
