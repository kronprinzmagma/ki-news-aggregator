import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Eigene Wegwerf-DB, bevor store.js (über deliver.js) geladen wird.
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ki-news-test-'));
process.env.KI_NEWS_DB = path.join(tmpDir, 'test.db');

const { recordQualityRejections, urlsRejectedRecently, closeStore } = await import('../lib/store.js');
const { toSwissSpelling } = await import('../lib/text-utils.js');
const { inspectWriteup } = await import('../lib/editorial.js');
const { buildReviewFooter } = await import('../deliver.js');

test.after(() => { closeStore(); fs.rmSync(tmpDir, { recursive: true, force: true }); });

test('von der Review abgelehnte Artikel bleiben im Rückblick-Fenster gesperrt', () => {
  recordQualityRejections({ run_date: '2026-11-26', items: [{ url: 'https://a.example/riemann', reason: 'wenig anwendbar' }] });
  recordQualityRejections({ run_date: '2026-11-10', items: [{ url: 'https://a.example/alt', reason: 'alt' }] });
  const rejected = urlsRejectedRecently(7, '2026-11-29');
  assert.ok(rejected.has('https://a.example/riemann'));
  assert.ok(!rejected.has('https://a.example/alt'), 'ausserhalb des Fensters');
});

test('der laufende Tag zählt nicht, ein Rerun ersetzt die Tagesliste', () => {
  recordQualityRejections({ run_date: '2026-11-30', items: [{ url: 'https://a.example/heute', reason: 'x' }] });
  assert.ok(!urlsRejectedRecently(7, '2026-11-30').has('https://a.example/heute'));
  recordQualityRejections({ run_date: '2026-11-30', items: [] });
  assert.ok(!urlsRejectedRecently(7, '2026-12-01').has('https://a.example/heute'));
});

test('toSwissSpelling ersetzt ß durch ss', () => {
  assert.equal(toSwissSpelling('Für die Entwicklung heißt das: Größe'), 'Für die Entwicklung heisst das: Grösse');
  assert.equal(toSwissSpelling(null), null);
});

test('Hinweis auf gekürzten Quellentext löst eine Überarbeitung aus', () => {
  const base = '**Was ist neu**\nEin neues Angebot.\n**Was es für die KI-Richtung heisst**\nEinfach testen.\n**Praktischer Hinweis**\nVergleiche zwei Antworten.';
  assert.deepEqual(inspectWriteup(base), []);
  for (const leak of ['Der Text bricht vor den weiteren Ergebnissen ab.', 'Die Quelle ist abgeschnitten.', 'Der Artikel endet hier ab.']) {
    assert.ok(inspectWriteup(`${base} ${leak}`).some(i => /Kürzung/.test(i)), leak);
  }
  // Normale Nachrichten mit «abgebrochen» ohne Bezug auf den Text bleiben erlaubt.
  assert.deepEqual(inspectWriteup(`${base} Das Training wurde nach drei Tagen abgebrochen.`), []);
});

test('Prüfkasten verwendet Einzahl bei einem Artikel', () => {
  const one = buildReviewFooter({ articleCount: 1, rewriteCount: 1 });
  assert.match(one, /Die veröffentlichte Aufbereitung wurde/);
  assert.match(one, /1 Text wurde überarbeitet/);
  assert.doesNotMatch(one, /Alle 1/);
  assert.match(buildReviewFooter({ articleCount: 3, rewriteCount: 2 }), /Alle 3 veröffentlichten Aufbereitungen wurden.*2 Texte wurden/s);
});
