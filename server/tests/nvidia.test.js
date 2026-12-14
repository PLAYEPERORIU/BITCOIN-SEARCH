import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeAnalysis } from '../nvidia.js';

const context = {
  id: 'test-id',
  sequence: 1,
  quote: { price: 98_000, timestamp: Date.now() },
  latencyMs: 840,
  tokens: 240,
  model: 'nvidia/test-nemotron',
};

test('normalizes and bounds a Nemotron JSON decision', () => {
  const result = normalizeAnalysis({
    action: 'watch',
    sellScore: 64.4,
    confidence: 130,
    headline: 'Momentum is weakening',
    summary: 'A concise evidence-based summary.',
    factors: [{ name: 'Momentum', sentiment: 'bearish', detail: 'Lower highs' }],
  }, context);
  assert.equal(result.action, 'WATCH');
  assert.equal(result.sellScore, 64);
  assert.equal(result.confidence, 100);
  assert.equal(result.factors[0].sentiment, 'bearish');
  assert.equal(result.isDemo, false);
});

test('rejects malformed decisions instead of inventing an AI signal', () => {
  assert.throws(() => normalizeAnalysis({ action: 'BUY', sellScore: 10 }, context), /invalid signal action/);
  assert.throws(() => normalizeAnalysis({ action: 'HOLD' }, context), /invalid sell score/);
});
