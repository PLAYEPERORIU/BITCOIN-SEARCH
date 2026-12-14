import test from 'node:test';
import assert from 'node:assert/strict';
import { AlertEngine } from '../alerts.js';

const settings = { sellThreshold: 75, confirmationsRequired: 2, cooldownMinutes: 15 };
const analysis = (sequence, overrides = {}) => ({
  id: `analysis-${sequence}`,
  sequence,
  action: 'SELL',
  sellScore: 82,
  confidence: 84,
  headline: 'Bearish confirmation',
  summary: 'Test summary',
  price: 98_000,
  isDemo: false,
  ...overrides,
});

test('requires consecutive confirmations before creating a sell alert', () => {
  const engine = new AlertEngine(() => settings);
  const first = engine.evaluate(analysis(1), 1_000_000);
  const second = engine.evaluate(analysis(2), 1_006_000);
  assert.equal(first.triggered, false);
  assert.equal(first.pending, 1);
  assert.equal(second.triggered, true);
  assert.equal(second.alert.sellScore, 82);
});

test('resets confirmation streak on HOLD and respects cooldown', () => {
  const engine = new AlertEngine(() => settings);
  engine.evaluate(analysis(1), 1_000_000);
  assert.equal(engine.evaluate(analysis(2, { action: 'HOLD', sellScore: 20 }), 1_006_000).pending, 0);
  engine.evaluate(analysis(3), 1_012_000);
  assert.equal(engine.evaluate(analysis(4), 1_018_000).triggered, true);
  engine.evaluate(analysis(5), 1_024_000);
  assert.equal(engine.evaluate(analysis(6), 1_030_000).reason, 'cooldown');
});

test('never emits live sell alerts for simulated preview analyses', () => {
  const engine = new AlertEngine(() => ({ ...settings, confirmationsRequired: 1 }));
  const result = engine.evaluate(analysis(1, { isDemo: true }));
  assert.equal(result.triggered, false);
  assert.equal(result.reason, 'ignored');
});
