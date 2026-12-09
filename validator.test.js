import test from 'node:test';
import assert from 'node:assert/strict';
import { validatePacket } from '../server/validator.js';
import { winProbability } from '../server/predictor.js';
import { REGIONS } from '../server/regions.js';

test('явка > 100% помечается', () => {
  assert.ok(validatePacket({ region: 'LVI', processed: 10, turnout: 104, votes: { A: 1 } }, null).length > 0);
});
test('нормальный пакет проходит', () => {
  assert.deepEqual(validatePacket({ region: 'LVI', processed: 10, turnout: 60, votes: { A: 100, B: 90 } }, null), []);
});
test('сумма процентов ≠ 100', () => {
  assert.ok(validatePacket({ region: 'LVI', processed: 10, votes: {}, percents: { A: 60, B: 30 } }, null).length > 0);
});
test('резкий скачок голосов', () => {
  const prev = { processed: 20, votes: { A: 1000, B: 1000 } };
  assert.ok(validatePacket({ region: 'LVI', processed: 21, votes: { A: 50000, B: 1000 } }, prev).length > 0);
});
test('убывание processed', () => {
  const prev = { processed: 50, votes: { A: 10 } };
  assert.ok(validatePacket({ region: 'LVI', processed: 40, votes: { A: 10 } }, prev).length > 0);
});
test('прогноз: явный лидер → вероятность ~1', () => {
  const regions = Object.fromEntries(REGIONS.map((r) => [r.id, { processed: 90, votes: { A: 700000, B: 300000 } }]));
  assert.ok(winProbability(regions, REGIONS, 300).pA > 0.95);
});
