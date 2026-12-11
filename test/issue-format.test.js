import assert from 'node:assert/strict';
import test from 'node:test';
import {
  articleMeta, parseArticleMetas, parseArticleSections, extractArticleUrls, extractWriteup,
} from '../lib/issue-format.js';

const artikel = { url: 'https://x.example/a', score: 4, quelle: 'q', titel: 'Titel A' };

test('articleMeta: Titel mit --> oder <!-- beenden den Kommentar nicht und bleiben lesbar', () => {
  const titel = 'Böse --> Titel <!-- mit <b>Tags</b>';
  const meta = articleMeta({ ...artikel, titel });
  assert.equal(meta.slice(0, -4).includes('-->'), false, 'nur das echte Ende enthält -->');
  assert.equal(meta.includes('<!--', 4), false);
  const [gelesen] = parseArticleMetas(`davor\n${meta}\ndanach`);
  assert.equal(gelesen.titel, titel);
});

test('articleMeta bevorzugt display_title vor titel', () => {
  const [gelesen] = parseArticleMetas(articleMeta({ ...artikel, display_title: 'Kurztitel' }));
  assert.equal(gelesen.titel, 'Kurztitel');
});

test('parseArticleMetas ignoriert defektes JSON, falsche Version und Marker ohne URL', () => {
  const body = [
    '<!-- ki-news-meta: {kaputt -->',
    '<!-- ki-news-meta: {"v":2,"url":"https://x.example/neu"} -->',
    '<!-- ki-news-meta: {"v":1,"score":3} -->',
    articleMeta(artikel),
  ].join('\n');
  assert.deepEqual(parseArticleMetas(body).map(m => m.url), ['https://x.example/a']);
  assert.deepEqual(parseArticleMetas(), []);
});

test('parseArticleSections: defekter Marker liefert meta null, ohne Block und Meta der Nachbarn zu verschieben', () => {
  const b = { ...artikel, url: 'https://x.example/b', titel: 'Titel B' };
  const body = `${articleMeta(artikel)}\nBlock A\n<!-- ki-news-meta: {kaputt -->\nBlock defekt\n${articleMeta(b)}\nBlock B`;
  const sections = parseArticleSections(body);
  assert.equal(sections.length, 3);
  assert.equal(sections[0].meta.url, 'https://x.example/a');
  assert.match(sections[0].block, /Block A/);
  assert.equal(sections[1].meta, null);
  assert.match(sections[1].block, /Block defekt/);
  assert.equal(sections[2].meta.url, 'https://x.example/b');
  assert.match(sections[2].block, /Block B/);
  assert.deepEqual(parseArticleSections(''), []);
});

test('extractArticleUrls nutzt die Marker und fällt ohne Marker auf das alte Score-Format zurück', () => {
  assert.deepEqual(extractArticleUrls(articleMeta(artikel)), ['https://x.example/a']);
  const alt = 'Score 4/5 · [quelle](https://x.example/alt1)\n\nScore 5/5 · [andere](https://x.example/alt2)';
  assert.deepEqual(extractArticleUrls(alt), ['https://x.example/alt1', 'https://x.example/alt2']);
  assert.deepEqual(extractArticleUrls('kein Artikel hier'), []);
  assert.deepEqual(extractArticleUrls(), []);
});

test('extractArticleUrls: gültiger Marker geht vor dem Rückfall-Format', () => {
  const body = `${articleMeta(artikel)}\nScore 4/5 · [quelle](https://x.example/anders)`;
  assert.deepEqual(extractArticleUrls(body), ['https://x.example/a']);
});

test('extractWriteup endet vor Trenner, Feedback-Kästchen oder Review-Details und ist sonst leer', () => {
  const text = '**Was ist neu**\nA.\n\n**Praktischer Hinweis**\nB.';
  assert.equal(extractWriteup(`Kopf\n${text}\n---\nRest`), text);
  assert.equal(extractWriteup(`${text}\n- [x] Besonders wertvoll\n- [ ] Thema nicht relevant`), text);
  assert.equal(extractWriteup(`${text}\n<details>Review</details>`), text);
  assert.equal(extractWriteup(text), text);
  assert.equal(extractWriteup('Nur ein Absatz ohne Aufbereitung'), '');
  assert.equal(extractWriteup(), '');
});
