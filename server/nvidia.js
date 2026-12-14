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
  const action = String(raw?.action || '').toUpperCase();
  if (!['HOLD', 'WATCH', 'SELL'].includes(action)) {
    throw new Error('Nemotron returned an invalid signal action.');
  }
  if (!Number.isFinite(Number(raw?.sellScore))) {
    throw new Error('Nemotron returned an invalid sell score.');
  }

  const allowedSentiments = ['bullish', 'bearish', 'neutral'];
  const factors = Array.isArray(raw.factors)
    ? raw.factors.slice(0, 4).map((factor, index) => ({
        name: cleanText(factor?.name, `Market factor ${index + 1}`, 48),
        sentiment: allowedSentiments.includes(factor?.sentiment) ? factor.sentiment : 'neutral',
        detail: cleanText(factor?.detail, 'Included in the current assessment.', 180),
      }))
    : [];

  return {
    id: context.id,
    sequence: context.sequence,
    createdAt: new Date().toISOString(),
    marketTimestamp: context.quote.timestamp,
    price: context.quote.price,
    action,
    sellScore: Math.round(clamp(raw.sellScore)),
    confidence: Math.round(clamp(raw.confidence ?? 50)),
    headline: cleanText(raw.headline, action === 'SELL' ? 'Exit conditions detected' : action === 'WATCH' ? 'Exit risk is increasing' : 'No confirmed exit signal', 110),
    summary: cleanText(raw.summary, 'Nemotron assessed the latest Bitcoin market snapshot.', 520),
    factors,
    invalidation: cleanText(raw.invalidation, 'Reassess when new market data arrives.', 220),
    latencyMs: context.latencyMs,
    tokens: context.tokens || 0,
    model: context.model,
    isDemo: false,
  };
}

const PROFILE_INSTRUCTIONS = {
  protective: 'Prioritize capital preservation. React to credible bearish confirmation early, while still requiring evidence.',
  balanced: 'Balance exit responsiveness against normal Bitcoin volatility. Avoid reacting to a single noisy tick.',
  patient: 'Tolerate normal pullbacks and require stronger trend deterioration before issuing a SELL action.',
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

    const systemPrompt = `You are Nemotron, a cautious Bitcoin market-monitoring analyst inside BITCOIN SEARCH.
Assess exit risk for an existing Bitcoin position using ONLY the market snapshot and recent observations supplied by the user.
You cannot predict the future, access external data, or place trades. Do not present speculation as certainty.
${PROFILE_INSTRUCTIONS[settings.riskProfile] || PROFILE_INSTRUCTIONS.balanced}
The application alert threshold is ${settings.sellThreshold}/100. Use action SELL only when sellScore is at or above that threshold AND multiple bearish conditions support an exit. Use WATCH for elevated but unconfirmed risk. Use HOLD when no credible exit setup is present.
Respond with one raw JSON object and no markdown using this exact shape:
{"action":"HOLD|WATCH|SELL","sellScore":0,"confidence":0,"headline":"short decision headline","summary":"two concise evidence-based sentences","factors":[{"name":"Momentum","sentiment":"bullish|bearish|neutral","detail":"specific evidence"}],"invalidation":"what would change this assessment"}
sellScore measures exit risk (0 = minimal exit risk, 100 = strongest exit evidence), not the probability of a price move. Confidence reflects data sufficiency. Keep at most 4 factors.`;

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
