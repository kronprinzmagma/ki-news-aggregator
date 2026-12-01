import { httpGet, parseRss, enrichFromUrl } from './_base.js';

// Offizieller Feed «Claude articles» (claude.com/blog leitet dorthin um):
// Produktmeldungen zu Claude-Apps, die nicht unter anthropic.com/news stehen.
// Der Feed hat nur Titel und Datum → Volltext von der Artikelseite.
const FEED_URL = 'https://claude.com/resources/articles/rss.xml';

export async function fetchArticles() {
  const xml = await httpGet(FEED_URL);
  const articles = parseRss(xml, 'claudeblog');
  if (articles.length === 0) throw new Error('Kein gültiger RSS-Feed empfangen');
  return Promise.all(articles.map(a => enrichFromUrl(a, { logTag: 'claudeblog', useMetaDescription: true })));
}
