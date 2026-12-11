import assert from 'node:assert/strict';
import test from 'node:test';
import { stripTags, extractCdata, toSwissSpelling } from '../lib/text-utils.js';
import { normalizeUrl } from '../lib/url.js';

test('stripTags entfernt Tags, decodiert Entities und faltet Leerraum', () => {
  assert.equal(stripTags('<p>Hallo&nbsp;<b>Welt</b></p>\n\n<p>zwei   Zeilen</p>'), 'Hallo Welt zwei Zeilen');
  assert.equal(stripTags('a &lt;b&gt; c'), 'a <b> c');
  assert.equal(stripTags(''), '');
});

test('extractCdata liefert den CDATA-Inhalt, sonst den getrimmten Text', () => {
  assert.equal(extractCdata('  <![CDATA[ Inhalt <b>roh</b> ]]>  '), 'Inhalt <b>roh</b>');
  assert.equal(extractCdata('  einfacher Text  '), 'einfacher Text');
  assert.equal(extractCdata('<![CDATA[]]>'), '');
});

test('toSwissSpelling ersetzt ß und ẞ, lässt Nicht-Texte unverändert', () => {
  assert.equal(toSwissSpelling('Er heißt Groß und STRAẞE'), 'Er heisst Gross und STRASSE');
  assert.equal(toSwissSpelling('Schon richtig'), 'Schon richtig');
  assert.equal(toSwissSpelling(null), null);
  assert.equal(toSwissSpelling(undefined), undefined);
  assert.equal(toSwissSpelling(42), 42);
});

test('normalizeUrl entfernt auch die Fragezeichen-Reste, wenn nur Tracking-Parameter da waren', () => {
  assert.equal(normalizeUrl('https://example.com/a?utm_source=x&utm_medium=y'), 'https://example.com/a');
  assert.equal(normalizeUrl('https://example.com/a?wt_mc=rss'), 'https://example.com/a');
});

test('normalizeUrl macht aus Domain-Wurzel mit und ohne Schrägstrich dieselbe Adresse', () => {
  assert.equal(normalizeUrl('https://example.com/'), normalizeUrl('https://example.com'));
});

test('normalizeUrl behält Gross- und Kleinschreibung von Pfad und Nicht-utm-Parametern', () => {
  assert.equal(normalizeUrl('https://Example.com/Pfad/Seite?Ref=ABC&utm_x=1'), 'https://example.com/Pfad/Seite?Ref=ABC');
});
