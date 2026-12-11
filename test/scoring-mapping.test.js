import assert from 'node:assert/strict';
import test from 'node:test';
import { mapScoreToolInput, scoreArticleWithPrefilter, SCORE_TOOL_SCHEMA } from '../lib/scoring.js';

const map = score => mapScoreToolInput({ score, reasoning: 'x', strategy_only: false }).score;

test('mapScoreToolInput begrenzt Scores auf 1 bis 5', () => {
  assert.equal(map(9), 5);
  assert.equal(map(100), 5);
  assert.equal(map(0), 1);
  assert.equal(map(-3), 1);
  for (const gueltig of [1, 2, 3, 4, 5]) assert.equal(map(gueltig), gueltig);
});

test('mapScoreToolInput rundet gebrochene Scores auf die nächste ganze Zahl', () => {
  assert.equal(map(3.6), 4);
  assert.equal(map(3.4), 3);
  assert.equal(map(5.4), 5);
  assert.equal(map('4'), 4);
});

test('mapScoreToolInput macht aus nicht-numerischen Scores null statt eines ungültigen Werts', () => {
  for (const kaputt of ['sehr gut', undefined, NaN, Infinity, -Infinity, {}, [1, 2]]) {
    assert.equal(map(kaputt), null, `Eingabe ${String(kaputt)}`);
  }
});

test('mapScoreToolInput übernimmt Begründung nur als Text und strategy_only nur bei echtem true', () => {
  assert.equal(mapScoreToolInput({ score: 3, reasoning: 'Satz.', strategy_only: true }).strategy_only, true);
  assert.equal(mapScoreToolInput({ score: 3, reasoning: 'Satz.', strategy_only: true }).begründung, 'Satz.');
  const r = mapScoreToolInput({ score: 3, reasoning: 42, strategy_only: 'true' });
  assert.equal(r.begründung, null);
  assert.equal(r.strategy_only, false);
});

test('Score-Schema verlangt Score, Begründung und strategy_only und begrenzt den Score auf 1 bis 5', () => {
  assert.deepEqual(SCORE_TOOL_SCHEMA.required, ['score', 'reasoning', 'strategy_only']);
  assert.equal(SCORE_TOOL_SCHEMA.properties.score.minimum, 1);
  assert.equal(SCORE_TOOL_SCHEMA.properties.score.maximum, 5);
});

test('scoreArticleWithPrefilter liefert für Show-HN und gekürzte Texte den festen Score ohne Modellaufruf', async () => {
  const showHn = await scoreArticleWithPrefilter({ quelle: 'hackernews-show', titel: 'T', rohtext: 'R' });
  assert.equal(showHn.score, 2);
  assert.equal(showHn.pre_filtered, 'show-hn');
  const gekuerzt = await scoreArticleWithPrefilter({ quelle: 'heise', titel: 'T', rohtext: 'R', truncated: true });
  assert.equal(gekuerzt.score, 2);
  assert.equal(gekuerzt.pre_filtered, 'truncated');
  // Show-HN gewinnt, wenn beides zutrifft.
  const beides = await scoreArticleWithPrefilter({ quelle: 'hackernews-show', truncated: true });
  assert.equal(beides.pre_filtered, 'show-hn');
});
