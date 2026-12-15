import test from 'node:test';
import assert from 'node:assert/strict';
import { CoinMarketCapClient, parseCoinMarketCapChart, parseCoinMarketCapQuote } from '../market.js';
import { MODES } from '../config.js';

test('parses a CoinMarketCap USD quote without an API key', () => {
  const quote = parseCoinMarketCapQuote({
    data: {
      1: {
        circulatingSupply: 19_800_000,
        quote: {
          2781: {
            price: 98_000.25,
            percentChange1h: 0.2,
            percentChange24h: 2.4,
            percentChange7d: 4.1,
            marketCap: 1_940_000_000_000,
            volume24h: 40_000_000_000,
            lastUpdated: '2026-01-01T00:00:00.000Z',
          },
        },
      },
    },
  });
  assert.equal(quote.price, 98_000.25);
  assert.equal(quote.change24h, 2.4);
  assert.equal(quote.source, 'CoinMarketCap');
  assert.equal(quote.isDemo, false);
  assert.equal(quote.has24hRange, false);
  assert.equal(quote.high24h, quote.price);
});

test('parses CoinMarketCap chart points and downsamples long series', () => {
  const points = {};
  for (let index = 0; index < 300; index += 1) {
    points[String(1_700_000_000 + index * 60)] = { v: [90_000 + index] };
  }
  const parsed = parseCoinMarketCapChart({ data: { points } }, 100);
  assert.equal(parsed.length, 100);
  assert.equal(parsed[0].price, 90_000);
  assert.equal(parsed.at(-1).price, 90_299);
  assert.equal(parsed[0].timestamp, 1_700_000_000_000);
  assert.equal(parsed.at(-1).timestamp, 1_700_000_000_000 + 299 * 60_000);
});

test('uses the reliable 1D provider chart for the local 1H view', async () => {
  const originalFetch = globalThis.fetch;
  let requestedUrl;
  globalThis.fetch = async (url) => {
    requestedUrl = new URL(url);
    return new Response(JSON.stringify({ data: { points: {
      1700000000: { v: [98000] },
      1700000060: { v: [98100] },
    } } }), { status: 200 });
  };
  try {
    const client = new CoinMarketCapClient({ chartUrl: 'https://api.coinmarketcap.com/chart', timeoutMs: 1000 });
    const points = await client.getChart('1H');
    assert.equal(requestedUrl.searchParams.get('range'), '1D');
    assert.equal(points.length, 2);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('monitoring modes enforce 10, 20, and 30 requests per minute', () => {
  assert.deepEqual([MODES.low.rpm, MODES.medium.rpm, MODES.high.rpm], [10, 20, 30]);
  assert.deepEqual([MODES.low.intervalMs, MODES.medium.intervalMs, MODES.high.intervalMs], [6_000, 3_000, 2_000]);
});
