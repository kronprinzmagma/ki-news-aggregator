// articlesForCoverage gegen eine temporäre SQLite-Datei.
import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';

test('articlesForCoverage liefert bestes Score im Fenster, Begründung und Veröffentlichung', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'coverage-db-'));
  const file = path.join(dir, 'test.db');
  process.env.KI_NEWS_DB = file;
  const store = await import('../lib/store.js');
  t.after(async () => { store.closeStore(); await fs.rm(dir, { recursive: true, force: true }); });

  const urls = { pub: 'https://x.example/pub', auswahl: 'https://x.example/auswahl', alt: 'https://x.example/alt' };
  for (const [name, url] of Object.entries(urls)) store.upsertArticle({ url, titel: `Artikel ${name}`, quelle: 'q', datum: '2026-11-25', rohtext: '' });
  store.upsertScore({ url: urls.pub, run_date: '2026-11-25', score: 5, begründung: 'stark' });
  store.upsertScore({ url: urls.auswahl, run_date: '2026-11-25', score: 3, begründung: 'mittel' });
  store.upsertScore({ url: urls.auswahl, run_date: '2026-11-26', score: 4, begründung: 'doch gut' });
  store.upsertScore({ url: urls.alt, run_date: '2026-10-01', score: 5, begründung: 'alt' });
  store.recordIssue({ run_date: '2026-11-25', issue_url: 'https://github.com/x/y/issues/1', articles: [{ url: urls.pub, score: 5, quelle: 'q', titel: 'Artikel pub' }] });

  // first_seen steht beim Anlegen auf «jetzt»; für den Test auf feste Tage setzen.
  const raw = new Database(file);
  raw.prepare('UPDATE articles SET first_seen = ? WHERE url IN (?, ?)').run('2026-11-25 05:40:00', urls.pub, urls.auswahl);
  raw.prepare('UPDATE articles SET first_seen = ? WHERE url = ?').run('2026-10-01 05:40:00', urls.alt);
  raw.close();

  const rows = store.articlesForCoverage({ from: '2026-11-22', to: '2026-12-03' }, { from: '2026-11-24', to: '2026-12-03' });
  const by = Object.fromEntries(rows.map(r => [r.url.split('/').pop(), r]));
  assert.equal(rows.length, 2, 'Artikel ausserhalb des Fensters fehlen');
  assert.deepEqual([by.pub.score, by.pub.begruendung, by.pub.veroeffentlicht], [5, 'stark', true]);
  assert.deepEqual([by.auswahl.score, by.auswahl.begruendung, by.auswahl.veroeffentlicht], [4, 'doch gut', false]);
});

test('htmlToText entfernt Markup über den DOM-Parser vollständig', async () => {
  const { htmlToText } = await import('../lib/coverage.js');
  for (const html of ['<scr<b>ipt>alert(1)</script>', '<p>a<script>b()</script></p>']) {
    assert.doesNotMatch(htmlToText(html), /<\s*script|b\(\)/i, html);
  }
  // Kodierte Zeichen bleiben reiner Text (die Ausgabe geht nur in den Extraktions-Prompt).
  assert.equal(htmlToText('&lt;b&gt; &amp; Co'), '<b> & Co');
  assert.equal(htmlToText('<a href="https://x.com/a">Link <i>i</i></a>'), 'Link i [https://x.com/a]');
});
