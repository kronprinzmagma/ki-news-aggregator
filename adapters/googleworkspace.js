import { httpGet, parseAtom } from './_base.js';
import { WORKSPACE_AI_PATTERN } from '../lib/config.js';

// Google Workspace Updates (offizieller Blog). workspaceupdates.googleblog.com
// leitet den Feed unverschlüsselt auf FeedBurner um, was lib/http blockiert,
// darum direkt per HTTPS. Der Feed liefert den Volltext, kein Seitenabruf.
const FEED_URL = 'https://feeds.feedburner.com/GoogleAppsUpdates';

// Gefiltert wird nur der Titel: Gemini wird in vielen Admin-Meldungen und in
// den Wochen-Zusammenfassungen am Rand erwähnt.
export function parseWorkspaceFeed(xml) {
  const all = parseAtom(xml, 'googleworkspace', { maxLength: 8000 });
  if (all.length === 0) throw new Error('Kein gültiger Atom-Feed empfangen');
  return all
    .filter(a => WORKSPACE_AI_PATTERN.test(a.titel))
    .map(a => ({ ...a, url: a.url.replace(/^http:\/\//, 'https://') }));
}

export async function fetchArticles() {
  return parseWorkspaceFeed(await httpGet(FEED_URL));
}
