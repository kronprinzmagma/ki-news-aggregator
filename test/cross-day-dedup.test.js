// loadRecentlyPublished: SQLite-Weg gegen eine temporäre Datei, GitHub-Rückfall
// gegen einen gemockten https.request. Synthetische Daten, kein Netz.
import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import https from 'node:https';
import { EventEmitter } from 'node:events';
import { articleMeta } from '../lib/issue-format.js';

const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'cross-day-db-'));
process.env.KI_NEWS_DB = path.join(dir, 'test.db');
const store = await import('../lib/store.js');
const { loadRecentlyPublished, findSimilarTitle, detectCrossDayDuplicate } = await import('../lib/cross-day-dedup.js');
test.after(async () => { store.closeStore(); await fs.rm(dir, { recursive: true, force: true }); });

function mockGithub(t, status, body) {
  const calls = [];
  t.mock.method(https, 'request', (options, callback) => {
    calls.push(options.path);
    const req = new EventEmitter();
    req.setTimeout = () => {}; req.write = () => {};
    req.end = () => queueMicrotask(() => {
      const res = new EventEmitter(); res.statusCode = status; callback(res);
      res.emit('data', Buffer.from(typeof body === 'string' ? body : JSON.stringify(body)));
      res.emit('end');
    });
    return req;
  });
  return calls;
}

const issue = (datum, artikel, extra = {}) => ({
  title: `KI Daily – ${datum}`,
  body: artikel.map(a => `${articleMeta(a)}\n### ${a.titel}\n`).join('\n'),
  ...extra,
});

test('ohne gespeicherte Issues und ohne Token meldet loadRecentlyPublished leer, ohne GitHub zu fragen', async t => {
  const calls = mockGithub(t, 200, []);
  const r = await loadRecentlyPublished(null, 7);
  assert.equal(r.source, 'empty');
  assert.equal(r.urls.size, 0);
  assert.deepEqual(r.titles, []);
  assert.equal(calls.length, 0);
});

test('GitHub-Rückfall liest nur Daily-Issues, ohne Pull Requests, ohne das Issue des Laufdatums, begrenzt auf lookbackDays', async t => {
  const a = (n) => ({ url: `https://x.example/${n}/?utm_source=rss#top`, titel: `Artikel ${n}`, quelle: 'q', score: 4 });
  const calls = mockGithub(t, 200, [
    issue('2026-12-10', [a('heute')]),
    issue('2026-12-09', [a('gestern')]),
    { ...issue('2026-12-08', [a('pr')]), pull_request: {} },
    { title: 'KI Weekly – 2026-W49', body: articleMeta(a('weekly')) },
    issue('2026-12-07', [a('vorgestern')]),
    issue('2026-12-06', [a('zu-alt')]),
  ]);
  const r = await loadRecentlyPublished('token-test', 2, '2026-12-10');
  assert.equal(r.source, 'github');
  assert.match(calls[0], /labels=summary/);
  assert.deepEqual([...r.urls].sort(), ['https://x.example/gestern', 'https://x.example/vorgestern']);
  assert.deepEqual(r.titles, ['Artikel gestern', 'Artikel vorgestern']);
});

test('GitHub-Rückfall entescapt Markdown-Zeichen in Titeln und liest alte Issues ohne Meta-Marker', async t => {
  mockGithub(t, 200, [{
    title: 'KI Daily – 2026-12-09',
    body: '### Agenten \\(neu\\) und \\*Evals\\*\n\nScore 4/5 · [quelle](https://x.example/alt)\n',
  }]);
  const r = await loadRecentlyPublished('token-test', 7);
  assert.deepEqual(r.titles, ['Agenten (neu) und *Evals*']);
  assert.deepEqual([...r.urls], ['https://x.example/alt']);
});

test('GitHub-Fehlerstatus und unlesbare Antwort ergeben leere Vortage statt eines Abbruchs', async t => {
  t.mock.method(console, 'warn', () => {});
  mockGithub(t, 500, 'Serverfehler');
  const fehlerStatus = await loadRecentlyPublished('token-test', 7);
  assert.equal(fehlerStatus.source, 'github-error');
  assert.equal(fehlerStatus.urls.size, 0);
  t.mock.restoreAll();
  t.mock.method(console, 'warn', () => {});
  mockGithub(t, 200, 'kein json');
  const kaputt = await loadRecentlyPublished('token-test', 7);
  assert.equal(kaputt.source, 'github-error');
  assert.deepEqual(kaputt.titles, []);
});

test('SQLite-Weg schliesst das Laufdatum aus, normalisiert URLs und fragt GitHub nicht', async t => {
  const calls = mockGithub(t, 200, []);
  store.recordIssue({ run_date: '2026-12-09', issue_url: 'https://github.com/x/y/issues/1', articles: [
    { url: 'https://x.example/gestern/?utm_medium=feed', score: 5, quelle: 'q', titel: 'Gestern wichtig' },
  ] });
  store.recordIssue({ run_date: '2026-12-10', issue_url: 'https://github.com/x/y/issues/2', articles: [
    { url: 'https://x.example/heute', score: 5, quelle: 'q', titel: 'Heute wichtig' },
  ] });
  const r = await loadRecentlyPublished('token-test', 7, '2026-12-10');
  assert.equal(r.source, 'sqlite');
  assert.deepEqual([...r.urls], ['https://x.example/gestern']);
  assert.deepEqual(r.titles, ['Gestern wichtig']);
  assert.equal(calls.length, 0);
});

test('findSimilarTitle trifft ohne Schlüsselwort-Überschneidung und bei leerer Liste nichts', () => {
  assert.equal(findSimilarTitle({ titel: 'Neues Sprachmodell mit Agenten' }, []), null);
  assert.equal(findSimilarTitle({ titel: 'Neues Sprachmodell mit Agenten' }, ['Wetter in Bern morgen']), null);
});

test('detectCrossDayDuplicate: URL-Treffer geht vor Titel-Treffer, ohne Treffer null', () => {
  const recent = { urls: new Set(['https://x.example/a']), titles: ['Anthropic veröffentlicht Claude Agenten SDK'] };
  const doppelt = detectCrossDayDuplicate({ url: 'https://x.example/a/?utm_x=1', titel: 'Anthropic veröffentlicht Claude Agenten SDK' }, recent);
  assert.deepEqual(doppelt, { reason: 'url', matched_title: null });
  assert.equal(detectCrossDayDuplicate({ url: 'https://x.example/b', titel: 'Wetter in Bern morgen' }, recent), null);
});
