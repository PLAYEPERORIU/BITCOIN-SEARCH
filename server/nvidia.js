const clamp = (value, min = 0, max = 100) => Math.min(max, Math.max(min, Number(value) || 0));
const cleanText = (value, fallback, maxLength = 360) => (
  typeof value === 'string' && value.trim() ? value.trim().slice(0, maxLength) : fallback
);

function extractJson(content) {
  const withoutThinking = String(content || '').replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  const withoutFence = withoutThinking.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  try {
    return JSON.parse(withoutFence);
  } catch {
    const start = withoutFence.indexOf('{');
    const end = withoutFence.lastIndexOf('}');
    if (start >= 0 && end > start) return JSON.parse(withoutFence.slice(start, end + 1));
    throw new Error('Nemotron did not return a valid JSON analysis.');
  }
}

export function normalizeAnalysis(raw, context) {
  const requestedAction = String(raw?.action || '').toUpperCase();
  let action = requestedAction;
  if (!['BUY', 'HOLD', 'WATCH', 'SELL'].includes(action)) {
    throw new Error('Nemotron returned an invalid signal action.');
  }
  if (!Number.isFinite(Number(raw?.buyScore)) || !Number.isFinite(Number(raw?.sellScore))) {
    throw new Error('Nemotron returned an invalid buy or sell score.');
  }

  const buyScore = Math.round(clamp(raw.buyScore));
  const sellScore = Math.round(clamp(raw.sellScore));
  const buyThreshold = context.buyThreshold ?? 75;
  const sellThreshold = context.sellThreshold ?? 75;
  const conflictingSignals = buyScore >= buyThreshold && sellScore >= sellThreshold;
  if (conflictingSignals
    || (action === 'BUY' && buyScore < buyThreshold)
    || (action === 'SELL' && sellScore < sellThreshold)) {
    action = 'WATCH';
  }

  const allowedSentiments = ['bullish', 'bearish', 'neutral'];
  const factors = Array.isArray(raw.factors)
    ? raw.factors.slice(0, 4).map((factor, index) => ({
        name: cleanText(factor?.name, `Market factor ${index + 1}`, 48),
        sentiment: allowedSentiments.includes(factor?.sentiment) ? factor.sentiment : 'neutral',
        detail: cleanText(factor?.detail, 'Included in the current assessment.', 180),
      }))
    : [];

  const fallbackHeadlines = {
    BUY: 'Entry conditions detected',
    SELL: 'Exit conditions detected',
    WATCH: 'Market setup is developing',
    HOLD: 'No confirmed entry or exit',
  };

  return {
    id: context.id,
    sequence: context.sequence,
    createdAt: new Date().toISOString(),
    marketTimestamp: context.quote.timestamp,
    price: context.quote.price,
    action,
    buyScore,
    sellScore,
    confidence: Math.round(clamp(raw.confidence ?? 50)),
    headline: action !== requestedAction
      ? fallbackHeadlines[action]
      : cleanText(raw.headline, fallbackHeadlines[action], 110),
    summary: cleanText(raw.summary, 'Nemotron assessed both entry and exit conditions in the latest Bitcoin market snapshot.', 520),
    factors,
    invalidation: cleanText(raw.invalidation, 'Reassess when new market data arrives.', 220),
    latencyMs: context.latencyMs,
    tokens: context.tokens || 0,
    model: context.model,
    isDemo: false,
  };
}

const PROFILE_INSTRUCTIONS = {
  protective: 'Prioritize capital preservation. Require clear bullish confirmation for BUY entries, while reacting earlier to credible bearish exit evidence.',
  balanced: 'Balance entry opportunity and exit responsiveness against normal Bitcoin volatility. Avoid reacting to a single noisy tick or chasing an extended move.',
  patient: 'Tolerate normal pullbacks and require stronger trend alignment before issuing either a BUY or SELL action.',
};

export class NvidiaNemotronClient {
  constructor(options) {
    this.options = options;
  }

  async analyze({ apiKey, quote, history, settings, id, sequence }) {
    const startedAt = Date.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.options.timeoutMs);
    const recent = history.slice(-24).map((point) => ({ t: point.timestamp, price: Number(point.price.toFixed(2)) }));
    const firstRecent = recent[0]?.price || quote.price;
    const recentChangePercent = firstRecent ? ((quote.price - firstRecent) / firstRecent) * 100 : 0;
    const rangePosition = quote.high24h > quote.low24h
      ? ((quote.price - quote.low24h) / (quote.high24h - quote.low24h)) * 100
      : null;

    const systemPrompt = `You are Nemotron, a cautious Bitcoin market-monitoring analyst inside BITCOIN SEARCH.
Assess BOTH potential entry (BUY) and exit (SELL) conditions for Bitcoin using ONLY the market snapshot and recent observations supplied by the user.
You cannot predict the future, access external data, or place trades. Do not present speculation as certainty.
${PROFILE_INSTRUCTIONS[settings.riskProfile] || PROFILE_INSTRUCTIONS.balanced}
The BUY alert threshold is ${settings.buyThreshold}/100 and the SELL alert threshold is ${settings.sellThreshold}/100.
Use action BUY only when buyScore meets its threshold AND multiple bullish conditions align with acceptable chase/range risk. A price increase alone is not sufficient evidence.
Use action SELL only when sellScore meets its threshold AND multiple bearish conditions support an exit.
Use WATCH when an entry or exit setup is developing, evidence conflicts, or data is insufficient. Use HOLD when neither side has a credible setup.
Respond with one raw JSON object and no markdown using this exact shape:
{"action":"BUY|HOLD|WATCH|SELL","buyScore":0,"sellScore":0,"confidence":0,"headline":"short decision headline","summary":"two concise evidence-based sentences covering both sides","factors":[{"name":"Momentum","sentiment":"bullish|bearish|neutral","detail":"specific evidence"}],"invalidation":"what would change this assessment"}
buyScore measures entry-setup strength and sellScore measures exit risk; they are independent 0-100 evidence scores, not probabilities, and do not need to sum to 100. Confidence reflects data sufficiency. Keep at most 4 factors.`;

    const marketPayload = {
      asset: 'BTC/USD',
      observedAt: new Date(quote.timestamp).toISOString(),
      price: quote.price,
      change1hPercent: quote.change1h,
      change24hPercent: quote.change24h,
      change7dPercent: quote.change7d,
      marketCapUsd: quote.marketCap,
      volume24hUsd: quote.volume24h,
      high24h: quote.high24h,
      low24h: quote.low24h,
      positionIn24hRangePercent: rangePosition === null ? null : Number(rangePosition.toFixed(2)),
      recentObservationChangePercent: Number(recentChangePercent.toFixed(4)),
      recentObservations: recent,
      source: 'CoinMarketCap public web quote',
    };

    try {
      const response = await fetch(`${this.options.baseUrl.replace(/\/$/, '')}/chat/completions`, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          model: this.options.model,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: JSON.stringify(marketPayload) },
          ],
          temperature: 0.15,
          top_p: 0.9,
          max_tokens: 700,
          stream: false,
        }),
      });

      if (!response.ok) {
        let providerMessage = '';
        try {
          const body = await response.json();
          providerMessage = body?.error?.message || body?.message || body?.detail || '';
        } catch {
          // A non-JSON provider error is still handled safely.
        }
        const error = new Error(providerMessage || `NVIDIA NIM responded with HTTP ${response.status}.`);
        error.status = response.status;
        error.retryAfter = response.headers.get('retry-after');
        throw error;
      }

      const payload = await response.json();
      const content = payload?.choices?.[0]?.message?.content;
      const raw = extractJson(content);
      return normalizeAnalysis(raw, {
        id,
        sequence,
        quote,
        buyThreshold: settings.buyThreshold,
        sellThreshold: settings.sellThreshold,
        latencyMs: Date.now() - startedAt,
        tokens: payload?.usage?.total_tokens || 0,
        model: this.options.model,
      });
    } catch (error) {
      if (error.name === 'AbortError') {
        const timeoutError = new Error('Nemotron analysis timed out. The next scheduled check will retry.');
        timeoutError.status = 408;
        throw timeoutError;
      }
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }
}
