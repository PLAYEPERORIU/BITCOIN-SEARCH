const firstFinite = (...values) => {
  for (const value of values) {
    if (value === null || value === undefined || value === '') continue;
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
};

const number = (...values) => firstFinite(...values) ?? 0;

const timestamp = (value) => {
  if (typeof value === 'number' || (typeof value === 'string' && /^\d{10}(?:\.\d+)?$|^\d{13}$/.test(value.trim()))) {
    const numeric = Number(value);
    return numeric < 10_000_000_000 ? numeric * 1000 : numeric;
  }
  const parsed = Date.parse(value || '');
  return Number.isFinite(parsed) ? parsed : Date.now();
};

export function parseCoinMarketCapQuote(payload, bitcoinId = '1', convertId = '2781') {
  const asset = payload?.data?.[bitcoinId]
    ?? payload?.data?.[String(bitcoinId)]
    ?? (payload?.data && typeof payload.data === 'object' ? Object.values(payload.data)[0] : null);
  const quote = asset?.quote?.[convertId] ?? asset?.quote?.USD
    ?? (asset?.quote && typeof asset.quote === 'object' ? Object.values(asset.quote)[0] : null);

  const price = number(quote?.price, asset?.statistics?.price);
  if (!asset || !quote || price <= 0) {
    const providerMessage = payload?.status?.error_message || payload?.message;
    throw new Error(providerMessage || 'CoinMarketCap returned an unexpected Bitcoin quote.');
  }

  const nativeHigh = firstFinite(quote.high24h, quote.high_24h, asset?.statistics?.high24h);
  const nativeLow = firstFinite(quote.low24h, quote.low_24h, asset?.statistics?.low24h);
  const has24hRange = Boolean(nativeHigh && nativeLow && nativeHigh > nativeLow);

  return {
    assetId: 1,
    symbol: 'BTC',
    name: 'Bitcoin',
    currency: 'USD',
    price,
    change1h: number(quote.percentChange1h, quote.percent_change_1h),
    change24h: number(quote.percentChange24h, quote.percent_change_24h, asset?.statistics?.priceChangePercentage24h),
    change7d: number(quote.percentChange7d, quote.percent_change_7d),
    marketCap: number(quote.marketCap, quote.market_cap, asset?.statistics?.marketCap),
    volume24h: number(quote.volume24h, quote.volume_24h, asset?.statistics?.volume24h),
    circulatingSupply: number(asset.circulatingSupply, asset.circulating_supply, asset?.statistics?.circulatingSupply),
    high24h: has24hRange ? Math.max(nativeHigh, price) : price,
    low24h: has24hRange ? Math.min(nativeLow, price) : price,
    has24hRange,
    timestamp: timestamp(quote.lastUpdated || quote.last_updated || payload?.status?.timestamp),
    source: 'CoinMarketCap',
    isDemo: false,
  };
}

export function parseCoinMarketCapChart(payload, maxPoints = 180) {
  const rawPoints = payload?.data?.points ?? payload?.points ?? payload?.data;
  const points = [];

  if (Array.isArray(rawPoints)) {
    for (const item of rawPoints) {
      const time = Array.isArray(item) ? item[0] : item?.timestamp ?? item?.time;
      const price = Array.isArray(item)
        ? (Array.isArray(item[1]) ? item[1][0] : item[1])
        : item?.price ?? item?.v?.[0] ?? item?.value;
      if (number(price) > 0 && time !== undefined) {
        points.push({ timestamp: timestamp(time), price: number(price) });
      }
    }
  } else if (rawPoints && typeof rawPoints === 'object') {
    for (const [time, value] of Object.entries(rawPoints)) {
      const price = Array.isArray(value)
        ? value[0]
        : value?.v?.[0] ?? value?.c?.[0] ?? value?.price ?? value?.value;
      if (number(price) > 0) points.push({ timestamp: timestamp(time), price: number(price) });
    }
  }

  points.sort((a, b) => a.timestamp - b.timestamp);
  if (points.length <= maxPoints) return points;
  const step = (points.length - 1) / (maxPoints - 1);
  return Array.from({ length: maxPoints }, (_, index) => points[Math.round(index * step)]);
}

export class CoinMarketCapClient {
  constructor(options) {
    this.options = options;
    this.cache = new Map();
  }

  async request(url, timeoutMs = this.options.timeoutMs) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, {
        signal: controller.signal,
        headers: {
          Accept: 'application/json',
          'User-Agent': 'Mozilla/5.0 (compatible; BitcoinSearch/1.0; +https://coinmarketcap.com/currencies/bitcoin/)',
          Referer: 'https://coinmarketcap.com/',
        },
      });
      if (!response.ok) {
        const error = new Error(`CoinMarketCap responded with HTTP ${response.status}.`);
        error.status = response.status;
        error.retryAfter = response.headers.get('retry-after');
        throw error;
      }
      return await response.json();
    } catch (error) {
      if (error.name === 'AbortError') throw new Error('CoinMarketCap request timed out.');
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }

  async getQuote() {
    const url = new URL(this.options.quotesUrl);
    url.searchParams.set('id', this.options.bitcoinId);
    url.searchParams.set('convertId', this.options.convertId);
    const payload = await this.request(url);
    return parseCoinMarketCapQuote(payload, this.options.bitcoinId, this.options.convertId);
  }

  async getChart(range = '1D', force = false) {
    const normalized = ['1H', '1D', '7D'].includes(range) ? range : '1D';
    const cached = this.cache.get(normalized);
    if (!force && cached && Date.now() - cached.savedAt < 5 * 60_000) return cached.points;

    const url = new URL(this.options.chartUrl);
    url.searchParams.set('id', this.options.bitcoinId);
    // CoinMarketCap's public chart consistently supports 1D; slice it locally for the 1H view.
    url.searchParams.set('range', normalized === '1H' ? '1D' : normalized);
    const payload = await this.request(url);
    const points = parseCoinMarketCapChart(payload);
    if (points.length < 2) throw new Error(`CoinMarketCap returned no ${normalized} chart points.`);
    this.cache.set(normalized, { savedAt: Date.now(), points });
    return points;
  }
}
