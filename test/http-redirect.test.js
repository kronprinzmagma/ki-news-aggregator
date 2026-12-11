// httpGet gegen einen gemockten https.get: Redirects, SSRF-Schutz bei Redirects,
// Header-Weitergabe, Grössengrenze und Statuscodes. Kein Netz, synthetische Antworten.
import assert from 'node:assert/strict';
import test from 'node:test';
import https from 'node:https';
import { EventEmitter } from 'node:events';
import { httpGet, describeNetworkError } from '../lib/http.js';

// Öffentliche IP-Literale: der SSRF-Schutz löst sie ohne DNS auf.
const START = 'https://93.184.216.34/start';

// Jede Antwort der Liste bedient einen Aufruf von https.get (in Reihenfolge).
function mockResponses(t, responses) {
  const calls = [];
  let n = 0;
  t.mock.method(https, 'get', (url, options, callback) => {
    calls.push({ url: String(url), headers: options.headers });
    const spec = responses[Math.min(n++, responses.length - 1)];
    const req = new EventEmitter();
    req.setTimeout = (ms, cb) => { req.timeoutCallback = cb; };
    req.destroy = err => { req.destroyed = true; queueMicrotask(() => req.emit('error', err)); };
    queueMicrotask(() => {
      const res = new EventEmitter();
      res.statusCode = spec.status ?? 200;
      res.headers = spec.headers ?? {};
      res.resume = () => {};
      callback(res);
      for (const chunk of spec.chunks ?? []) {
        if (req.destroyed) return; // zerstörte Verbindung liefert keine Daten und kein Ende mehr
        res.emit('data', Buffer.from(chunk));
      }
      if (!req.destroyed) res.emit('end');
    });
    return req;
  });
  return calls;
}

const redirect = (location, status = 302) => ({ status, headers: { location } });

test('httpGet folgt einer Redirect-Kette bis zum Ziel und liefert dessen Text', async t => {
  const calls = mockResponses(t, [
    redirect('/zwei', 301),
    redirect('https://93.184.216.34/drei', 307),
    { chunks: ['Ziel erreicht'] },
  ]);
  assert.equal(await httpGet(START), 'Ziel erreicht');
  assert.deepEqual(calls.map(c => c.url), [START, 'https://93.184.216.34/zwei', 'https://93.184.216.34/drei']);
});

test('httpGet bricht oberhalb von maxRedirects mit Fehler ab', async t => {
  const calls = mockResponses(t, [redirect('/weiter')]);
  await assert.rejects(() => httpGet(START, { maxRedirects: 2 }), /Zu viele Redirects/);
  assert.equal(calls.length, 3, 'Ausgangsaufruf plus genau zwei Redirects');
});

test('httpGet folgt genau maxRedirects Redirects noch', async t => {
  mockResponses(t, [redirect('/a'), redirect('/b'), { chunks: ['ok'] }]);
  assert.equal(await httpGet(START, { maxRedirects: 2 }), 'ok');
});

test('httpGet lehnt einen Redirect auf http:// ab, ohne die Zieladresse abzurufen', async t => {
  const calls = mockResponses(t, [redirect('http://93.184.216.34/klartext'), { chunks: ['darf nie kommen'] }]);
  await assert.rejects(() => httpGet(START), /Unsichere URL blockiert/);
  assert.equal(calls.length, 1);
});

test('httpGet blockiert Redirects auf private, lokale und Metadaten-Adressen', async t => {
  const ziele = [
    'https://127.0.0.1/admin',
    'https://10.1.2.3/intern',
    'https://169.254.169.254/latest/meta-data',
    'https://[::1]/intern',
    'https://[::ffff:7f00:1]/intern',
    '//10.0.0.1/intern',
    'https://localhost/intern',
  ];
  for (const ziel of ziele) {
    const calls = mockResponses(t, [redirect(ziel), { chunks: ['darf nie kommen'] }]);
    await assert.rejects(() => httpGet(START), /blockiert/, `Ziel ${ziel}`);
    assert.equal(calls.length, 1, `Ziel ${ziel} wurde nicht abgerufen`);
    t.mock.restoreAll();
  }
});

test('httpGet verwirft eigene Header beim Wechsel auf einen anderen Host', async t => {
  const calls = mockResponses(t, [redirect('https://b.example.test/ziel'), { chunks: ['ok'] }]);
  await httpGet('https://a.example.test/start', {
    enforceSafeUrl: false,
    headers: { 'x-api-key': 'geheim-test', Authorization: 'Bearer geheim-test' },
  });
  assert.equal(calls[0].headers['x-api-key'], 'geheim-test');
  assert.equal(calls[1].headers['x-api-key'], undefined);
  assert.equal(calls[1].headers.Authorization, undefined);
  assert.ok(calls[1].headers['User-Agent'], 'Standard-Header bleiben gesetzt');
});

test('httpGet behält eigene Header bei Redirects auf demselben Host', async t => {
  const calls = mockResponses(t, [redirect('/neuer-pfad'), { chunks: ['ok'] }]);
  await httpGet('https://a.example.test/start', {
    enforceSafeUrl: false,
    headers: { 'x-api-key': 'geheim-test' },
  });
  assert.equal(calls[1].url, 'https://a.example.test/neuer-pfad');
  assert.equal(calls[1].headers['x-api-key'], 'geheim-test');
});

test('httpGet bricht ab, sobald die Antwort maxResponseBytes überschreitet', async t => {
  mockResponses(t, [{ chunks: ['12345', '67890', 'X'] }]);
  await assert.rejects(() => httpGet(START, { maxResponseBytes: 10 }), /Response zu gross/);
});

test('httpGet akzeptiert eine Antwort, die genau maxResponseBytes gross ist', async t => {
  mockResponses(t, [{ chunks: ['12345', '67890'] }]);
  assert.equal(await httpGet(START, { maxResponseBytes: 10 }), '1234567890');
});

test('httpGet meldet Nicht-2xx-Status als Fehler mit Statuscode', async t => {
  for (const status of [404, 500, 304]) {
    mockResponses(t, [{ status }]);
    await assert.rejects(() => httpGet(START), new RegExp(`HTTP ${status}`));
    t.mock.restoreAll();
  }
});

test('httpGet behandelt einen Redirect ohne Location-Header als Fehlerstatus', async t => {
  mockResponses(t, [{ status: 302 }]);
  await assert.rejects(() => httpGet(START), /HTTP 302/);
});

test('describeNetworkError ergänzt Codes und URL, wenn der Fehler keine Meldung hat', () => {
  const leer = Object.assign(new Error(''), { errors: [{ code: 'ECONNREFUSED' }, { code: 'ECONNREFUSED' }, { code: 'ETIMEDOUT' }] });
  const beschrieben = describeNetworkError(leer, 'https://example.test/feed');
  assert.match(beschrieben.message, /ECONNREFUSED, ETIMEDOUT/);
  assert.match(beschrieben.message, /https:\/\/example\.test\/feed/);
  assert.equal(beschrieben.code, 'ECONNREFUSED');
});

test('describeNetworkError lässt Fehler mit Meldung unverändert', () => {
  const err = new Error('ECONNRESET beim Lesen');
  assert.equal(describeNetworkError(err, 'https://example.test'), err);
});
