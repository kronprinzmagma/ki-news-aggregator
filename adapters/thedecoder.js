import { httpGet, parseRss, enrichFromUrl } from './_base.js';

// THE DECODER (deutschsprachig, reines KI-Medium → kein KI-Filter).
// Eine Feed-Seite hat nur 10 Einträge, etwa einen Tag. Die zweite Seite
// verhindert, dass an vollen Tagen Meldungen fehlen.
const FEED_URL = 'https://the-decoder.de/feed/';

const AD_TITLE = /^Webinar\s*\|/i;
const IMAGE_CREDIT = /^.{0,80}?prompted by THE DECODER\s+/;
const PAGE_TAIL = 'KI-News ohne Hype';

// Entfernt Bildnachweis am Anfang sowie Abo-Werbung und die Titel älterer
// Beiträge («Im Kontext») am Ende.
export function cleanDecoderText(text = '') {
  const cut = text.lastIndexOf(PAGE_TAIL);
  return (cut > 0 ? text.slice(0, cut) : text).replace(IMAGE_CREDIT, '').trim();
}

export async function fetchArticles() {
  const first = parseRss(await httpGet(FEED_URL), 'thedecoder');
  if (first.length === 0) throw new Error('Kein gültiger RSS-Feed empfangen');
  let second = [];
  try {
    second = parseRss(await httpGet(`${FEED_URL}?paged=2`), 'thedecoder');
  } catch (err) {
    console.warn(`[thedecoder] Zweite Feed-Seite nicht lesbar: ${err.message}`);
  }
  const articles = [...first, ...second].filter(a => !AD_TITLE.test(a.titel));
  const enriched = await Promise.all(articles.map(a => enrichFromUrl(a, { logTag: 'thedecoder' })));
  return enriched.map(a => ({ ...a, rohtext: cleanDecoderText(a.rohtext) }));
}
