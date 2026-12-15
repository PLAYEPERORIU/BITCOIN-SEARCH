import test from 'node:test';
import assert from 'node:assert/strict';
import { AlertEngine } from '../alerts.js';

const settings = { buyThreshold: 75, sellThreshold: 75, confirmationsRequired: 2, cooldownMinutes: 15 };
const analysis = (sequence, overrides = {}) => ({
  id: `analysis-${sequence}`,
  sequence,
  action: 'SELL',
  buyScore: 18,
  sellScore: 82,
  confidence: 84,
  headline: 'Bearish confirmation',
  summary: 'Test summary',
  price: 98_000,
  isDemo: false,
  ...overrides,
});
const buy = (sequence, overrides = {}) => analysis(sequence, {
  action: 'BUY',
  buyScore: 84,
  sellScore: 16,
  headline: 'Bullish confirmation',
  ...overrides,
});

test('requires consecutive confirmations before creating a sell alert', () => {
  const engine = new AlertEngine(() => settings);
  const first = engine.evaluate(analysis(1), 1_000_000);
  const second = engine.evaluate(analysis(2), 1_006_000);
  assert.equal(first.triggered, false);
  assert.equal(first.pending, 1);
  assert.equal(second.triggered, true);
  assert.equal(second.alert.side, 'SELL');
  assert.equal(second.alert.score, 82);
});

test('creates confirmed BUY alerts and keeps BUY and SELL cooldowns independent', () => {
  const engine = new AlertEngine(() => settings);
  engine.evaluate(buy(1), 1_000_000);
  const buyAlert = engine.evaluate(buy(2), 1_006_000);
  assert.equal(buyAlert.triggered, true);
  assert.equal(buyAlert.alert.side, 'BUY');
  assert.equal(buyAlert.alert.title, 'Potential Bitcoin entry signal');

  engine.evaluate(analysis(3), 1_012_000);
  const sellAlert = engine.evaluate(analysis(4), 1_018_000);
  assert.equal(sellAlert.triggered, true, 'A BUY cooldown must never suppress a SELL alert');
  assert.equal(sellAlert.alert.side, 'SELL');

  engine.evaluate(buy(5), 1_024_000);
  assert.equal(engine.evaluate(buy(6), 1_030_000).reason, 'cooldown');
});

test('resets or switches the streak when market evidence changes', () => {
  const engine = new AlertEngine(() => settings);
  engine.evaluate(buy(1), 1_000_000);
  const switched = engine.evaluate(analysis(2), 1_006_000);
  assert.equal(switched.pending, 1);
  assert.equal(switched.side, 'SELL');
  assert.equal(engine.evaluate(buy(3, { action: 'HOLD', buyScore: 20 }), 1_012_000).pending, 0);
});

test('never emits live trade alerts for simulated preview analyses', () => {
  const engine = new AlertEngine(() => ({ ...settings, confirmationsRequired: 1 }));
  const result = engine.evaluate(buy(1, { isDemo: true }));
  assert.equal(result.triggered, false);
  assert.equal(result.reason, 'ignored');
});
