import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeAnalysis } from '../nvidia.js';

const context = {
  id: 'test-id',
  sequence: 1,
  quote: { price: 98_000, timestamp: Date.now() },
  buyThreshold: 75,
  sellThreshold: 75,
  latencyMs: 840,
  tokens: 240,
  model: 'nvidia/test-nemotron',
};

test('normalizes and bounds a dual-sided Nemotron JSON decision', () => {
  const result = normalizeAnalysis({
    action: 'buy',
    buyScore: 84.4,
    sellScore: 18.2,
    confidence: 130,
    headline: 'Bullish alignment is confirmed',
    summary: 'A concise evidence-based summary.',
    factors: [{ name: 'Momentum', sentiment: 'bullish', detail: 'Higher highs' }],
  }, context);
  assert.equal(result.action, 'BUY');
  assert.equal(result.buyScore, 84);
  assert.equal(result.sellScore, 18);
  assert.equal(result.confidence, 100);
  assert.equal(result.factors[0].sentiment, 'bullish');
  assert.equal(result.isDemo, false);
});

test('downgrades threshold-inconsistent or conflicting actions to WATCH', () => {
  assert.equal(normalizeAnalysis({ action: 'BUY', buyScore: 60, sellScore: 10 }, context).action, 'WATCH');
  assert.equal(normalizeAnalysis({ action: 'SELL', buyScore: 86, sellScore: 82 }, context).action, 'WATCH');
});

test('rejects malformed decisions instead of inventing an AI signal', () => {
  assert.throws(() => normalizeAnalysis({ action: 'SHORT', buyScore: 10, sellScore: 80 }, context), /invalid signal action/);
  assert.throws(() => normalizeAnalysis({ action: 'HOLD', sellScore: 10 }, context), /invalid buy or sell score/);
});
