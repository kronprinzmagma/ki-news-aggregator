// Zeitlimits und Netzfehler: echte Funktionspfade gegen einen lokalen Server.
// https.request/get werden dorthin umgeleitet; die Zeitlimits sind verkürzt,
// die Socket-Semantik von Node bleibt echt. Kein Zugriff nach aussen.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { claudeBatch, BatchStuckError } from '../lib/claude.js';

const haengt = () => {};
const netzfehler = (res) => res.socket.destroy();
const abbruch = (res) => {
  res.writeHead(200, { 'content-length': '1000' });
  res.write('{"id"', () => setTimeout(() => res.socket.destroy(), 20));
};
const ok = (body) => (res) => res.end(typeof body === 'string' ? body : JSON.stringify(body));

async function startServer(t, route) {
  const server = http.createServer((req, res) => route(req)(res));
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  t.after(() => { server.closeAllConnections(); server.close(); });
  return server.address().port;
}

// ─── Batch-Bewertung ────────────────────────────────────────────────────────

const ergebnis = JSON.stringify({
  custom_id: 'a',
  result: { type: 'succeeded', message: { model: 'test', stop_reason: 'end_turn', content: [{ type: 'text', text: 'fertig' }] } },
});
const status = (processing_status) => ok({ id: 'b1', processing_status, results_url: 'https://api.anthropic.com/results' });

async function batch(t, { polls = [], results = ok(ergebnis), sonstPoll = status('ended') } = {}, opts = {}) {
  process.env.ANTHROPIC_API_KEY = 'test-only';
  const gesehen = { polls: 0 };
  const port = await startServer(t, (req) => {
    if (req.method === 'POST') return status('in_progress');
    if (req.url === '/results') return results;
    return polls[gesehen.polls++] || sonstPoll;
  });
  const original = http.request;
  t.mock.method(https, 'request', (options, callback) => {
    const req = original({ ...options, hostname: '127.0.0.1', port }, callback);
    const setTimeoutEcht = req.setTimeout.bind(req);
    req.setTimeout = (_ms, cb) => setTimeoutEcht(150, cb);
    return req;
  });
  const lauf = claudeBatch(
    [{ custom_id: 'a', model: 'test', maxTokens: 10, messages: [{ role: 'user', content: 'x' }] }],
    { pollIntervalMs: 5, ...opts },
  );
  return { lauf, gesehen };
}

test('Batch: normaler Erfolg', { timeout: 5000 }, async t => {
  const { lauf } = await batch(t);
  assert.equal((await lauf).get('a').text, 'fertig');
});

for (const [name, stoerung] of [['Netzfehler', netzfehler], ['hängender Verbindung', haengt], ['Abbruch mitten in der Antwort', abbruch]]) {
  test(`Batch: einzelne Statusabfrage mit ${name} wird wiederholt`, { timeout: 5000 }, async t => {
    const { lauf, gesehen } = await batch(t, { polls: [stoerung] });
    assert.equal((await lauf).get('a').text, 'fertig');
    assert.equal(gesehen.polls, 2);
  });
}

test('Batch: dauerhafter Netzfehler endet an der Gesamtfrist mit Rückfall-Fehler', { timeout: 5000 }, async t => {
  const { lauf } = await batch(t, { sonstPoll: netzfehler }, { maxWaitMs: 100 });
  await assert.rejects(lauf, err => err instanceof BatchStuckError && /Zeitlimit/.test(err.message));
});

test('Batch: hängender Resultat-Download bricht mit Timeout ab', { timeout: 5000 }, async t => {
  const { lauf } = await batch(t, { results: haengt });
  await assert.rejects(lauf, /Results-Download Timeout/);
});

test('Batch: abgebrochener Resultat-Download bricht ab statt offen zu bleiben', { timeout: 5000 }, async t => {
  const { lauf } = await batch(t, { results: abbruch });
  await assert.rejects(lauf, /aborted/);
});

// ─── Archiv-Build ───────────────────────────────────────────────────────────

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Läuft als eigener Prozess auf einer Kopie, damit kein echtes _site/ ersetzt wird.
async function archiv(t, { seite = ok({ body_html: '<p>Inhalt</p>' }), mp3 = ok('mp3'), liste } = {}) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'archiv-test-'));
  for (const name of ['lib', 'scripts', 'package.json']) {
    await fs.cp(path.join(repo, name), path.join(dir, name), { recursive: true });
  }
  const issue = { number: 1, title: 'KI Daily – 2026-01-01', body: 'daily-2026-01-01.mp3' };
  const port = await startServer(t, (req) => {
    if (req.url.includes('labels=summary')) return ok([issue]);
    if (req.url.includes('labels=weekly-digest')) return ok([]);
    if (req.url.includes('/releases/tags/')) {
      return liste || ok({ assets: [{ name: 'daily-2026-01-01.mp3', size: 3, browser_download_url: 'https://github.com/audio.mp3' }] });
    }
    if (req.url === '/audio.mp3') return mp3;
    return seite;
  });
  const umleitung = path.join(dir, 'umleitung.mjs');
  await fs.writeFile(umleitung, `
    import http from 'node:http';
    import https from 'node:https';
    const um = (fn) => (options, callback) => {
      const req = fn({ ...options, hostname: '127.0.0.1', port: ${port} }, callback);
      const echt = req.setTimeout.bind(req);
      req.setTimeout = (_ms, cb) => echt(500, cb);
      return req;
    };
    https.request = um(http.request);
    https.get = um(http.get);
  `);
  const ausgabe = await new Promise((resolve) => {
    execFile(
      process.execPath,
      ['--import', pathToFileURL(umleitung).href, path.join(dir, 'scripts', 'build-archive.js')],
      { cwd: dir, env: { PATH: process.env.PATH, GH_PAT: 'test-only' }, timeout: 8000 },
      (err, stdout, stderr) => resolve({ err, text: stdout + stderr }),
    );
  });
  assert.ok(!ausgabe.err?.killed, `Build blieb hängen: ${ausgabe.text}`);
  const lies = (datei) => fs.readFile(path.join(dir, '_site', datei), 'utf-8');
  return { code: ausgabe.err ? ausgabe.err.code : 0, text: ausgabe.text, lies };
}

test('Archiv: normaler Erfolg', { timeout: 15000 }, async t => {
  const { code, text, lies } = await archiv(t);
  assert.equal(code, 0, text);
  assert.match(await lies('daily/2026-01-01.html'), /Inhalt/);
  assert.match(await lies('feed-daily.xml'), /github\.io\/ki-news-aggregator\/audio\//);
});

for (const [stelle, name] of [['liste', 'Audio-Liste'], ['seite', 'Issue-Seite'], ['mp3', 'MP3-Download']]) {
  for (const [art, stoerung] of [['Zeitlimit', haengt], ['Abbruch', abbruch]]) {
    test(`Archiv: ${art} bei ${name} endet mit Exit 1 (kein Deploy)`, { timeout: 15000 }, async t => {
      const { code, text } = await archiv(t, { [stelle]: stoerung });
      assert.equal(code, 1, text);
      assert.match(text, /Site unvollständig, kein Deploy/);
    });
  }

  test(`Archiv: HTTP 504 bei ${name} bleibt beim bisherigen Rückfall`, { timeout: 15000 }, async t => {
    const fehler = (res) => { res.statusCode = 504; res.end('Gateway Timeout'); };
    const { code, text } = await archiv(t, { [stelle]: fehler });
    assert.equal(code, 0, text);
  });
}
