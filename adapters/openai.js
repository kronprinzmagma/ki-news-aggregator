import { httpGet, parseRss, enrichFromUrl } from './_base.js';

// Offizieller OpenAI-News-Feed. Er enthält das ganze Archiv mit kurzen
// Anrissen → Volltext von der Artikelseite (nur im Ingest-Fenster).
const FEED_URL = 'https://openai.com/news/rss.xml';

// Nach «Keep reading» folgen die Titel anderer Beiträge. Sie gehören nicht zum
// Artikel und würden sonst mitbewertet und aufbereitet.
export function cleanOpenAiText(text = '') {
  const cut = text.lastIndexOf(' Keep reading ');
  return cut >= 500 ? text.slice(0, cut) : text;
}

export async function fetchArticles() {
  const xml = await httpGet(FEED_URL);
  const articles = parseRss(xml, 'openai');
  if (articles.length === 0) throw new Error('Kein gültiger RSS-Feed empfangen');
  const enriched = await Promise.all(articles.map(a => enrichFromUrl(a, { logTag: 'openai', useMetaDescription: true })));
  return enriched.map(a => ({ ...a, rohtext: cleanOpenAiText(a.rohtext) }));
}
