// Tests für den Abdeckungs-Abgleich (lib/coverage.js). Kein Netz, Claude wird durch eine Attrappe ersetzt.
import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  isoWeek, defaultWeek, weekFor, htmlToText, parseFeedPosts, selectReferencePosts, REFERENCE_FEEDS,
  extractReferenceNews, splitByRelevance, loadWeekFromDir, urlKey, classify, matchCoverage, summarize, renderReport, historyEntry,
} from '../lib/coverage.js';

const week = weekFor('2026-11-24', '2026-11-30');

test('isoWeek und defaultWeek: Sonntagslauf prüft die Woche, die vor 7 Tagen endete', () => {
  assert.equal(isoWeek('2026-11-24'), 48);
  assert.deepEqual(defaultWeek('2026-12-06'), { from: '2026-11-23', to: '2026-11-29', kw: 48 }); // Sonntag
  assert.deepEqual(defaultWeek('2026-12-04'), { from: '2026-11-16', to: '2026-11-22', kw: 47 }); // Freitag
});

test('htmlToText behält Links als [url], entfernt Bild-Links und Tags', () => {
  const html = '<p>Neu bei <a href="https://example.com/a?x=1&amp;y=2">Acme</a> <a href="https://substackcdn.com/x.png">bild</a></p><script>evil()</script><p>Zweiter</p>';
  assert.equal(htmlToText(html), 'Neu bei Acme [https://example.com/a?x=1&y=2] bild\nZweiter');
});

const FEED = `<rss><channel>
<item><title><![CDATA[[AINews] Gemini 4 kommt]]></title><link>https://latent.space/p/a</link><pubDate>Wed, 25 Nov 2026 04:29:07 GMT</pubDate><content:encoded><![CDATA[<p>${'Text. '.repeat(120)}</p><h2>AI Twitter Recap</h2><p>${'Tweet. '.repeat(200)}</p>]]></content:encoded></item>
<item><title>[AINews] Zu alt</title><link>https://latent.space/p/b</link><pubDate>Sat, 14 Nov 2026 04:29:07 GMT</pubDate><content:encoded>${'x'.repeat(500)}</content:encoded></item>
<item><title>Deep Dive Podcast</title><link>https://latent.space/p/c</link><pubDate>Wed, 25 Nov 2026 04:29:07 GMT</pubDate><content:encoded>${'x'.repeat(500)}</content:encoded></item>
</channel></rss>`;

test('selectReferencePosts nimmt nur passende Titel im Zeitraum und kappt AINews vor dem Twitter-Teil', () => {
  const posts = parseFeedPosts(FEED);
  assert.equal(posts.length, 3);
  const found = selectReferencePosts(posts, REFERENCE_FEEDS[0], week);
  assert.equal(found.length, 1);
  assert.equal(found[0].title, '[AINews] Gemini 4 kommt');
  assert.ok(!found[0].text.includes('Tweet.'));
});

test('extractReferenceNews entfernt Doppelte und Nicht-HTTP-Links, vergibt Nummern', async () => {
  const structured = async () => ({ meldungen: [
    { titel: 'A', kurz: 'a', wichtigkeit: 'hoch', urls: ['https://a.example/x', 'javascript:1'], quelle: 'q' },
    { titel: 'a', kurz: 'dupe', wichtigkeit: 'mittel', urls: [], quelle: 'q' },
    { titel: 'B', kurz: 'b', wichtigkeit: 'mittel', urls: [], quelle: 'q' },
  ] });
  const refs = await extractReferenceNews([{ feedName: 'F', title: 't', published: '2026-11-25T00:00:00Z', text: 'x' }], week, { structured });
  assert.deepEqual(refs.map(r => [r.id, r.titel, r.urls.length]), [[1, 'A', 1], [2, 'B', 0]]);
  assert.deepEqual(await extractReferenceNews([], week, { structured }), []);
});

test('urlKey ignoriert www, Parameter und Schlussstrich', () => {
  assert.equal(urlKey('https://www.Example.com/a/b/?utm_source=x#h'), 'example.com/a/b');
});

test('classify: veröffentlicht vor Auswahl vor Scoring, ohne Treffer Quellenlücke', () => {
  assert.equal(classify([]).status, 'quellenluecke');
  assert.equal(classify([{ score: 2 }, { score: 3 }]).status, 'scoring');
  assert.equal(classify([{ score: null }]).status, 'scoring');
  assert.equal(classify([{ score: 4 }]).status, 'auswahl');
  assert.equal(classify([{ score: 5 }, { score: 4, veroeffentlicht: true }]).status, 'veroeffentlicht');
});

const candidates = [
  { url: 'https://www.heise.de/news/x-1.html?wt_mc=rss', titel: 'Nvidia holt Huang als Chef zurück', quelle: 'heise', score: 5, begruendung: '', veroeffentlicht: true },
  { url: 'https://example.com/anthropic-pricing', titel: 'Anthropic senkt API-Preise für Sonnet deutlich', quelle: 'hn', score: 3, begruendung: 'Preis', veroeffentlicht: false },
  { url: 'https://example.com/eu-act', titel: 'EU verschiebt Pflichten des AI Act', quelle: 'theverge', score: 4, begruendung: 'Regulierung', veroeffentlicht: false },
  { url: 'https://example.com/other', titel: 'Völlig anderes Thema Kochen', quelle: 'hn', score: 1, begruendung: '', veroeffentlicht: false },
];

test('matchCoverage: URL, Titel, Claude und Quellenlücke; erfundene Artikelnummern zählen nicht', async () => {
  const refs = [
    { id: 1, titel: 'Nvidia Chef', kurz: 'x', wichtigkeit: 'hoch', urls: ['https://heise.de/news/x-1.html'] },
    { id: 2, titel: 'Anthropic senkt Preise für Sonnet deutlich', kurz: 'Preise', wichtigkeit: 'hoch', urls: [] },
    { id: 3, titel: 'Brüssel schiebt Fristen für KI-Gesetz auf', kurz: 'Regulierung des AI Act', wichtigkeit: 'mittel', urls: [] },
    { id: 4, titel: 'Neues Open-Weights-Modell von Amazon', kurz: 'Ergo, Vergleich mit Anthropic', wichtigkeit: 'hoch', urls: [] },
  ];
  let calls = 0;
  const structured = async ({ messages, logTag }) => {
    if (logTag === 'coverage-published') return { zuordnungen: [] };
    calls++;
    assert.ok(!messages[0].content.includes('Kochen'), 'Vorauswahl lässt Artikel ohne Überschneidung weg');
    return { zuordnungen: [{ meldung: 3, artikel: [1, 99] }, { meldung: 4, artikel: [99] }] };
  };
  const rows = await matchCoverage(refs, candidates, { structured });
  assert.equal(calls, 1);
  assert.deepEqual(rows.map(r => [r.status, r.how]), [
    ['veroeffentlicht', 'url'],
    ['scoring', 'titel'],
    ['auswahl', 'claude'],
    ['quellenluecke', null], // Claude nannte eine erfundene Artikelnummer
  ]);
  const s = summarize(rows);
  assert.equal(s.all.total, 4);
  assert.equal(s.recall, 25);
  assert.equal(s.recall_hoch, 33.3);
  assert.equal(s.gelesen, 75);
});

test('summarize ohne Meldungen liefert null statt NaN', () => {
  assert.equal(summarize([]).recall, null);
});

test('renderReport nennt Ursachen, Zuordnung und maskiert Markdown', async () => {
  const refs = [
    { id: 1, titel: 'A *fett*', kurz: 'k', wichtigkeit: 'hoch', urls: ['https://a.example/x'] },
    { id: 2, titel: 'EU Act', kurz: 'AI Act Regulierung', wichtigkeit: 'mittel', urls: ['https://example.com/eu-act'] },
  ];
  const rows = await matchCoverage(refs, candidates, { structured: async () => ({ zuordnungen: [] }) });
  const summary = summarize(rows);
  const md = renderReport({ week, rows, summary, posts: [{ feedName: 'F', published: '2026-11-25T00:00:00Z' }], usd: 0.05 });
  assert.match(md, /KI-generierter Inhalt/);
  assert.match(md, /Relevanz ab 4\)/);
  assert.doesNotMatch(md, /\$\{RELEVANCE_MIN\}/);
  assert.match(md, /Nie gelesen \(Quellenlücke\) – 1/);
  assert.match(md, /Score 4 oder höher, nicht im Daily \(Auswahl\) – 1/);
  assert.match(md, /A \\\*fett\\\*/);
  assert.match(md, /Unter dem Ziel/);
  assert.match(md, /0\.050 USD/);
  const entry = historyEntry({ week, summary, usd: 0.05 });
  assert.deepEqual([entry.kw, entry.meldungen, entry.quellenluecke, entry.auswahl, entry.usd], [48, 2, 1, 1, 0.05]);
});

test('loadWeekFromDir führt Artikel, Scores und veröffentlichte Artikel zusammen', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'coverage-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const w = (name, data) => fs.writeFile(path.join(dir, name), JSON.stringify(data));
  const a = { titel: 'Eins', url: 'https://x.example/1?utm_source=a', quelle: 'q', datum: '2026-11-25' };
  await w('articles-2026-11-25.json', [a, { ...a, url: 'https://x.example/2', titel: 'Zwei' }]);
  await w('scored-2026-11-25.json', [{ ...a, score: 4, 'begründung': 'gut' }]);
  await w('run-summary-2026-11-25.json', { deliver: { issue_articles: [{ titel: 'Eins', url: 'https://x.example/1', quelle: 'q', score: 4 }] } });
  await w('articles-2026-10-01.json', [{ ...a, url: 'https://x.example/alt' }]); // ausserhalb des Fensters
  const rows = await loadWeekFromDir(dir, week);
  assert.equal(rows.length, 2);
  const eins = rows.find(r => r.titel === 'Eins');
  assert.deepEqual([eins.score, eins.begruendung, eins.veroeffentlicht], [4, 'gut', true]);
  assert.equal(rows.find(r => r.titel === 'Zwei').score, null);
});

test('matchCoverage: gleiche Geschichte unter anderer URL im Daily zählt als veröffentlicht (Stufe 2)', async () => {
  const pool = [
    { url: 'https://latent.space/p/gemini-4-neon', titel: '[AINews] Gemini 4 Neon', quelle: 'latentspace', score: 4, begruendung: '', veroeffentlicht: false },
    { url: 'https://charonhub.deeplearning.ai/gemini-4', titel: 'Google Gemini 4: Planer-Modell und günstiges Ausführungsmodell im Agenten', quelle: 'thebatch', score: 4, begruendung: '', veroeffentlicht: true },
    { url: 'https://heise.de/siren-sammel', titel: 'KI-Sammelmeldung der Woche', quelle: 'heise', score: 3, begruendung: '', veroeffentlicht: false },
    { url: 'https://example.com/siren', titel: 'Anthropic testet mit Siren, wann KI-Agenten ihre Befugnisse überschreiten', quelle: 'heise', score: 5, begruendung: '', veroeffentlicht: true },
  ];
  const refs = [
    { id: 1, titel: 'Gemini 4 Neon', kurz: 'Google Modell', wichtigkeit: 'hoch', relevanz: 5, urls: ['https://latent.space/p/gemini-4-neon'] },
    { id: 2, titel: 'Anthropic Siren', kurz: 'Test', wichtigkeit: 'hoch', relevanz: 5, urls: ['https://heise.de/siren-sammel'] },
  ];
  const seen = [];
  const structured = async ({ messages, logTag }) => {
    seen.push(logTag);
    assert.equal(logTag, 'coverage-published');
    const prompt = messages[0].content;
    assert.match(prompt, /Gemini 4: Planer-Modell/);
    assert.match(prompt, /Siren, wann KI-Agenten/); // alle veröffentlichten Artikel werden mitgegeben
    assert.ok(!prompt.includes('Sammelmeldung der Woche'), 'unveröffentlichte Artikel gehören nicht in Stufe 2');
    return { zuordnungen: [{ meldung: 1, artikel: [1] }, { meldung: 2, artikel: [2] }] };
  };
  const rows = await matchCoverage(refs, pool, { structured });
  assert.deepEqual(seen, ['coverage-published']);
  assert.deepEqual(rows.map(r => r.status), ['veroeffentlicht', 'veroeffentlicht']);
  assert.equal(summarize(rows).recall, 100);
});

test('splitByRelevance und summarize zählen nur Meldungen ab Relevanz 4', () => {
  const refs = [{ relevanz: 5 }, { relevanz: 4 }, { relevanz: 3 }, { relevanz: 1 }];
  const { relevant, ausserhalb } = splitByRelevance(refs);
  assert.equal(relevant.length, 2);
  assert.equal(ausserhalb.length, 2);
  const rows = [{ ref: { wichtigkeit: 'hoch' }, status: 'veroeffentlicht' }, { ref: { wichtigkeit: 'mittel' }, status: 'scoring' }];
  const s = summarize(rows, ausserhalb);
  assert.deepEqual([s.all.total, s.ausserhalb, s.recall, s.recall_hoch], [2, 2, 50, 100]);
});

test('renderReport zeigt nicht relevante Meldungen eingeklappt mit Begründung', () => {
  const ausserhalb = [{ titel: 'Cognition bei 78 Mrd.', urls: ['https://a.example'], relevanz: 2, relevanz_grund: 'Finanzierung ohne Produktfolge' }];
  const md = renderReport({ week, rows: [], summary: summarize([], ausserhalb), posts: [], ausserhalb });
  assert.match(md, /Für das Profil nicht relevant – 1/);
  assert.match(md, /Finanzierung ohne Produktfolge/);
  assert.doesNotMatch(md, /Unter dem Ziel/); // keine relevanten Meldungen: kein Fehlalarm
});
