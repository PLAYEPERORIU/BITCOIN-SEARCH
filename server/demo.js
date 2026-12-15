import crypto from 'node:crypto';

function seededRandom(seed) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createDemoQuote(now = Date.now()) {
  const wave = Math.sin(now / 45_000) * 18;
  return {
    assetId: 1,
    symbol: 'BTC',
    name: 'Bitcoin',
    currency: 'USD',
    price: Number((98_642.8 + wave).toFixed(2)),
    change1h: 0.46,
    change24h: 2.84,
    change7d: 5.17,
    marketCap: 1_952_400_000_000,
    volume24h: 42_860_000_000,
    circulatingSupply: 19_800_000,
    high24h: 100_184.2,
    low24h: 95_318.4,
    timestamp: now,
    source: 'Simulated preview',
    isDemo: true,
  };
}

export function generateDemoHistory(range = '1D', endPrice = 98_642.8, now = Date.now()) {
  const ranges = {
    '1H': { count: 61, duration: 60 * 60_000, drift: -0.0046, amplitude: 0.0012, seed: 14 },
    '1D': { count: 97, duration: 24 * 60 * 60_000, drift: -0.0276, amplitude: 0.0048, seed: 42 },
    '7D': { count: 169, duration: 7 * 24 * 60 * 60_000, drift: -0.0492, amplitude: 0.009, seed: 77 },
  };
  const selected = ranges[range] || ranges['1D'];
  const random = seededRandom(selected.seed);
  const startPrice = endPrice * (1 + selected.drift);
  let noise = 0;

  return Array.from({ length: selected.count }, (_, index) => {
    const progress = index / (selected.count - 1);
    noise = noise * 0.7 + (random() - 0.5) * selected.amplitude;
    const trend = startPrice + (endPrice - startPrice) * progress;
    const wave = Math.sin(progress * Math.PI * 5.2) * selected.amplitude * 0.8
      + Math.sin(progress * Math.PI * 13) * selected.amplitude * 0.28;
    const envelope = Math.sin(progress * Math.PI);
    const price = index === selected.count - 1
      ? endPrice
      : trend * (1 + (wave + noise) * envelope);
    return {
      timestamp: Math.round(now - selected.duration + progress * selected.duration),
      price: Number(price.toFixed(2)),
    };
  });
}

export function nextDemoQuote(previous, now = Date.now()) {
  const elapsed = Math.max(1, (now - previous.timestamp) / 1000);
  const drift = Math.sin(now / 38_000) * 3.2 + Math.cos(now / 91_000) * 2.1;
  const price = Number(Math.max(1, previous.price + drift * (elapsed / 4)).toFixed(2));
  return {
    ...previous,
    price,
    change1h: Number((previous.change1h + Math.sin(now / 70_000) * 0.002).toFixed(2)),
    change24h: Number((previous.change24h + (price - previous.price) / previous.price * 100).toFixed(2)),
    high24h: Math.max(previous.high24h, price),
    low24h: Math.min(previous.low24h, price),
    timestamp: now,
  };
}

export function createDemoAnalysis(quote, history, sequence) {
  const recent = history.slice(-8);
  const first = recent[0]?.price || quote.price;
  const momentum = ((quote.price - first) / first) * 100;
  const rangePosition = quote.high24h > quote.low24h
    ? ((quote.price - quote.low24h) / (quote.high24h - quote.low24h)) * 100
    : 50;
  const sellScore = Math.max(12, Math.min(72, Math.round(31 - momentum * 85 - quote.change1h * 5)));
  const buyScore = Math.max(12, Math.min(74, Math.round(
    58 + momentum * 95 + quote.change1h * 5 + quote.change24h * 0.8 - Math.max(0, rangePosition - 70) * 0.2,
  )));
  const action = sellScore >= 58 ? 'WATCH' : buyScore >= 70 ? 'WATCH' : 'HOLD';
  const constructive = momentum >= -0.015;

  return {
    id: crypto.randomUUID(),
    sequence,
    createdAt: new Date().toISOString(),
    marketTimestamp: quote.timestamp,
    price: quote.price,
    action,
    buyScore,
    sellScore,
    confidence: 82,
    headline: sellScore >= 58
      ? 'Momentum is cooling — keep watching'
      : buyScore >= 70
        ? 'Bullish setup is building'
        : 'No confirmed entry or exit',
    summary: constructive
      ? 'Short-term momentum is constructive, but the entry setup has not reached its confirmation threshold. The agent is watching for stronger bullish alignment while monitoring downside risk.'
      : 'Short-term momentum has softened, reducing the quality of new entries. The next checks will look for either a confirmed bearish exit setup or a credible stabilization before reconsidering an entry.',
    factors: [
      {
        name: 'Price momentum',
        sentiment: constructive ? 'bullish' : 'neutral',
        detail: `${momentum >= 0 ? '+' : ''}${momentum.toFixed(3)}% across recent observations`,
      },
      {
        name: '24h trend',
        sentiment: quote.change24h >= 0 ? 'bullish' : 'bearish',
        detail: `${quote.change24h >= 0 ? '+' : ''}${quote.change24h.toFixed(2)}% over the last 24 hours`,
      },
      {
        name: 'Volatility',
        sentiment: 'neutral',
        detail: 'Price remains inside the current 24h range',
      },
    ],
    invalidation: 'Stronger bullish alignment would raise the buy score; sustained downside follow-through would raise the sell score.',
    latencyMs: 0,
    tokens: 0,
    model: 'Simulated preview — Nemotron not called',
    isDemo: true,
  };
}
