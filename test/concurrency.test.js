import assert from 'node:assert/strict';
import test from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { runWithConcurrency } from '../lib/concurrency.js';

test('runWithConcurrency liefert die Ergebnisse in Eingabereihenfolge, auch bei umgekehrter Dauer', async () => {
  const items = [30, 20, 10, 0];
  const out = await runWithConcurrency(items, 4, async ms => { await sleep(ms); return `fertig-${ms}`; });
  assert.deepEqual(out, ['fertig-30', 'fertig-20', 'fertig-10', 'fertig-0']);
});

test('runWithConcurrency startet nie mehr als limit Tasks gleichzeitig und nutzt das Limit aus', async () => {
  let laufend = 0;
  let maximal = 0;
  const items = Array.from({ length: 10 }, (_, i) => i);
  const out = await runWithConcurrency(items, 3, async i => {
    laufend += 1;
    maximal = Math.max(maximal, laufend);
    await sleep(5);
    laufend -= 1;
    return i * 2;
  });
  assert.equal(maximal, 3);
  assert.deepEqual(out, items.map(i => i * 2));
});

test('runWithConcurrency gibt bei leerer Liste eine leere Liste zurück und ruft die Task nie auf', async () => {
  let aufrufe = 0;
  const out = await runWithConcurrency([], 5, async () => { aufrufe += 1; });
  assert.deepEqual(out, []);
  assert.equal(aufrufe, 0);
});

test('runWithConcurrency reicht Element und Index an die Task weiter', async () => {
  const out = await runWithConcurrency(['a', 'b', 'c'], 2, async (item, index) => `${index}:${item}`);
  assert.deepEqual(out, ['0:a', '1:b', '2:c']);
});

test('runWithConcurrency arbeitet mit limit 0 oder negativem limit sequenziell ab statt nichts zu tun', async () => {
  for (const limit of [0, -2]) {
    let laufend = 0;
    let maximal = 0;
    const out = await runWithConcurrency([1, 2, 3], limit, async i => {
      laufend += 1; maximal = Math.max(maximal, laufend);
      await sleep(1);
      laufend -= 1;
      return i;
    });
    assert.deepEqual(out, [1, 2, 3]);
    assert.equal(maximal, 1);
  }
});

test('runWithConcurrency verarbeitet jedes Element genau einmal, auch wenn limit grösser als die Liste ist', async () => {
  const gesehen = [];
  await runWithConcurrency([1, 2], 50, async i => { gesehen.push(i); });
  assert.deepEqual(gesehen.sort(), [1, 2]);
});

test('runWithConcurrency reicht den Fehler einer Task weiter (Aufrufer fängt Einzelfehler selbst)', async () => {
  await assert.rejects(
    () => runWithConcurrency([1, 2, 3], 2, async i => {
      if (i === 2) throw new Error('Task 2 kaputt');
      return i;
    }),
    /Task 2 kaputt/,
  );
});
