import test from 'node:test';
import assert from 'node:assert/strict';
import { BitcoinSearchAgent } from '../agent.js';
import { config, MODES } from '../config.js';

function makeAgent(secret = 'nvapi-private-test-key-1234567890') {
  const localConfig = {
    ...config,
    coinmarketcap: { ...config.coinmarketcap },
    nvidia: { ...config.nvidia, apiKey: secret },
    agent: { ...config.agent, autostart: false, demoFallback: false },
  };
  const agent = new BitcoinSearchAgent(localConfig, MODES);
  const now = Date.now();
  const quote = {
    assetId: 1,
    symbol: 'BTC',
    name: 'Bitcoin',
    currency: 'USD',
    price: 98_000,
    change1h: 0.2,
    change24h: 2.1,
    change7d: 4.5,
    marketCap: 1_900_000_000_000,
    volume24h: 40_000_000_000,
    circulatingSupply: 19_800_000,
    high24h: 98_000,
    low24h: 98_000,
    has24hRange: false,
    timestamp: now,
    source: 'CoinMarketCap',
    isDemo: false,
  };
  agent.market = {
    getQuote: async () => ({ ...quote, timestamp: Date.now() }),
    getChart: async () => [
      { timestamp: now - 3_600_000, price: 95_500 },
      { timestamp: now - 1_800_000, price: 99_200 },
      { timestamp: now, price: 98_000 },
    ],
  };
  return { agent, secret };
}

test('initializes one quote without duplicate AI calls and derives 24h bounds', async () => {
  const { agent } = makeAgent();
  agent.running = true;
  await agent.initialize();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(agent.stats.totalAiRequests, 0);
  assert.equal(agent.quote.high24h, 99_200);
  assert.equal(agent.quote.low24h, 95_500);

  let receivedQuote;
  agent.nvidia.analyze = async ({ quote, sequence }) => {
    receivedQuote = quote;
    return {
      id: `decision-${sequence}`,
      sequence,
      createdAt: new Date().toISOString(),
      marketTimestamp: quote.timestamp,
      price: quote.price,
      action: 'HOLD',
      sellScore: 20,
      confidence: 80,
      headline: 'No exit signal',
      summary: 'Test decision',
      factors: [],
      invalidation: 'New data',
      latencyMs: 1,
      tokens: 10,
      model: 'test',
      isDemo: false,
    };
  };
  await agent.executeCycle();
  assert.equal(agent.stats.totalAiRequests, 1);
  assert.equal(receivedQuote.high24h, 99_200);
  agent.stop();
});

test('never exposes the private NVIDIA key in public agent state', () => {
  const { agent, secret } = makeAgent();
  const serialized = JSON.stringify(agent.getState());
  assert.equal(serialized.includes(secret), false);
  assert.equal(agent.getState().nvidia.configured, true);
  assert.match(agent.getState().nvidia.keyPreview, /7890$/);
});
