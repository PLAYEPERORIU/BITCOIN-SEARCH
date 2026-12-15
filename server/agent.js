import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';
import { AlertEngine } from './alerts.js';
import { createDemoAnalysis, createDemoQuote, generateDemoHistory, nextDemoQuote } from './demo.js';
import { CoinMarketCapClient } from './market.js';
import { NvidiaNemotronClient } from './nvidia.js';

const pruneRecent = (items, now = Date.now(), windowMs = 60_000) => items.filter((time) => now - time < windowMs);
const iso = (value) => (value ? new Date(value).toISOString() : null);
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

function retryAfterMs(header, fallback) {
  if (!header) return fallback;
  const seconds = Number(header);
  if (Number.isFinite(seconds)) return clamp(seconds * 1000, 1000, 300_000);
  const date = Date.parse(header);
  return Number.isFinite(date) ? clamp(date - Date.now(), 1000, 300_000) : fallback;
}

function downsample(points, maxPoints = 180) {
  if (points.length <= maxPoints) return points;
  const step = (points.length - 1) / (maxPoints - 1);
  return Array.from({ length: maxPoints }, (_, index) => points[Math.round(index * step)]);
}

export class BitcoinSearchAgent extends EventEmitter {
  constructor(config, modes) {
    super();
    this.config = config;
    this.modes = modes;
    this.market = new CoinMarketCapClient(config.coinmarketcap);
    this.nvidia = new NvidiaNemotronClient(config.nvidia);
    this.mode = config.agent.defaultMode;
    this.running = false;
    this.initializing = false;
    this.initialized = false;
    this.isDemo = false;
    this.demoReason = '';
    this.nextLiveRetryAt = 0;
    this.reconnecting = false;
    this.quote = null;
    this.currentAnalysis = null;
    this.analyses = [];
    this.events = [];
    this.alerts = [];
    this.liveHistory = [];
    this.dayBounds = null;
    this.nextChartRefreshAt = 0;
    this.sequence = 0;
    this.activeCycles = 0;
    this.activeAi = 0;
    this.lastCycleStartedAt = 0;
    this.cycleTimes = [];
    this.priceRequestTimes = [];
    this.aiRequestTimes = [];
    this.marketPausedUntil = 0;
    this.aiPausedUntil = 0;
    this.aiBlocked = false;
    this.marketFailures = 0;
    this.aiFailures = 0;
    this.apiKey = config.nvidia.apiKey;
    this.keySource = this.apiKey ? 'environment' : null;
    this.settings = { ...config.defaults };
    this.alertEngine = new AlertEngine(() => this.settings);
    this.startedAt = Date.now();
    this.stats = {
      totalCycles: 0,
      totalAiRequests: 0,
      successfulAiRequests: 0,
      failedRequests: 0,
      skippedCycles: 0,
      totalTokens: 0,
      lastPriceAt: null,
      lastAnalysisAt: null,
      priceLatencyMs: null,
      aiLatencyMs: null,
    };
    this.providers = {
      coinmarketcap: {
        status: 'connecting',
        lastSuccessAt: null,
        error: null,
      },
      nvidia: {
        status: this.apiKey ? 'ready' : 'not_configured',
        lastSuccessAt: null,
        error: null,
      },
    };
  }

  start() {
    if (this.timer) return;
    this.log('info', 'Agent initialized', `Monitoring mode set to ${this.modes[this.mode].label} · ${this.modes[this.mode].rpm} requests/min.`);
    if (!this.apiKey) {
      this.log('warning', 'NVIDIA API key needed', 'Price monitoring can run now. Connect a private NVIDIA key to enable live Nemotron analysis.');
    }
    if (this.config.agent.autostart) {
      this.running = true;
      this.initialize();
    }
    this.timer = setInterval(() => this.schedule(), 250);
  }

  stop() {
    clearInterval(this.timer);
    this.timer = null;
  }

  emitState() {
    this.emit('state', this.getState());
  }

  log(type, title, message) {
    const event = {
      id: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      type,
      title,
      message: String(message).slice(0, 400),
    };
    this.events.unshift(event);
    this.events = this.events.slice(0, 80);
    this.emitState();
    return event;
  }

  async initialize() {
    if (this.initializing) return;
    this.initializing = true;
    this.providers.coinmarketcap.status = this.isDemo ? 'demo' : 'connecting';
    this.providers.coinmarketcap.error = null;
    this.emitState();

    try {
      const startedAt = Date.now();
      const quote = await this.market.getQuote();
      this.adoptLiveQuote(quote, Date.now() - startedAt);
      this.initialized = true;
      this.initializing = false;
      this.lastCycleStartedAt = Date.now();
      this.nextChartRefreshAt = Date.now() + 15 * 60_000;
      this.log('success', 'CoinMarketCap connected', 'Live Bitcoin price feed is active. No CoinMarketCap API key is required.');
      this.market.getChart('1D').then((points) => {
        this.updateDayBounds(points);
        this.emitState();
      }).catch(() => {});
    } catch (error) {
      this.initializing = false;
      this.initialized = true;
      this.providers.coinmarketcap.status = 'offline';
      this.providers.coinmarketcap.error = error.message;
      if (this.config.agent.demoFallback) {
        this.activateDemo(error.message);
      } else {
        this.log('error', 'CoinMarketCap unavailable', `${error.message} The agent will retry automatically.`);
        this.marketPausedUntil = Date.now() + 15_000;
        this.emitState();
      }
    }
  }

  updateDayBounds(points) {
    const cutoff = Date.now() - 24 * 60 * 60_000;
    const recent = points.filter((point) => point.timestamp >= cutoff && point.price > 0);
    if (!recent.length) return;
    this.dayBounds = {
      high: Math.max(...recent.map((point) => point.price)),
      low: Math.min(...recent.map((point) => point.price)),
    };
    if (this.quote && !this.quote.isDemo && !this.quote.has24hRange) {
      this.quote = {
        ...this.quote,
        high24h: Math.max(this.dayBounds.high, this.quote.price),
        low24h: Math.min(this.dayBounds.low, this.quote.price),
      };
    }
  }

  adoptLiveQuote(incomingQuote, latencyMs = null) {
    const wasDemo = this.isDemo;
    let quote = incomingQuote;
    if (this.dayBounds) {
      this.dayBounds.high = Math.max(this.dayBounds.high, quote.price);
      this.dayBounds.low = Math.min(this.dayBounds.low, quote.price);
    }
    if (!quote.has24hRange && this.dayBounds) {
      quote = {
        ...quote,
        high24h: this.dayBounds.high,
        low24h: this.dayBounds.low,
      };
    }
    this.isDemo = false;
    this.demoReason = '';
    this.reconnecting = false;
    this.quote = quote;
    this.stats.lastPriceAt = Date.now();
    this.stats.priceLatencyMs = latencyMs;
    this.providers.coinmarketcap = {
      status: 'online',
      lastSuccessAt: new Date().toISOString(),
      error: null,
    };
    this.marketFailures = 0;
    this.marketPausedUntil = 0;
    this.liveHistory.push({ timestamp: quote.timestamp, price: quote.price });
    this.liveHistory = this.liveHistory.slice(-1_500);

    if (wasDemo) {
      this.analyses = [];
      this.currentAnalysis = null;
      this.alertEngine.reset();
      if (this.providers.nvidia.status === 'demo') {
        this.providers.nvidia.status = this.apiKey ? 'ready' : 'not_configured';
      }
      this.log('success', 'Live market feed restored', 'Simulated preview data has been replaced with live CoinMarketCap data.');
    }
  }

  activateDemo(reason) {
    const firstActivation = !this.isDemo;
    this.isDemo = true;
    this.demoReason = String(reason || 'Live CoinMarketCap is unreachable from this server.').slice(0, 220);
    this.nextLiveRetryAt = Date.now() + 60_000;
    this.reconnecting = false;
    this.quote = createDemoQuote();
    this.liveHistory = [];
    this.providers.coinmarketcap = {
      status: 'demo',
      lastSuccessAt: null,
      error: this.demoReason,
    };
    this.providers.nvidia.status = 'demo';
    this.providers.nvidia.error = null;
    this.runDemoCycle();
    if (firstActivation) {
      this.log('warning', 'Simulated preview enabled', 'CoinMarketCap is unreachable from this server. All prices and insights are labeled DEMO; no live buy or sell alerts will fire.');
    }
  }

  async retryLive() {
    if (this.reconnecting) return;
    this.reconnecting = true;
    this.emitState();
    await this.initialize();
    if (this.isDemo) this.reconnecting = false;
    this.emitState();
  }

  schedule() {
    const now = Date.now();
    if (!this.running || !this.initialized || this.initializing) return;

    if (this.isDemo) {
      if (now >= this.nextLiveRetryAt && !this.reconnecting) {
        this.nextLiveRetryAt = now + 60_000;
        this.retryLive().catch(() => {});
      }
      if (now - this.lastCycleStartedAt >= this.modes[this.mode].intervalMs) {
        this.lastCycleStartedAt = now;
        this.runDemoCycle();
      }
      return;
    }

    if (now >= this.nextChartRefreshAt) {
      this.nextChartRefreshAt = now + 15 * 60_000;
      this.market.getChart('1D', true).then((points) => {
        this.updateDayBounds(points);
        this.emitState();
      }).catch(() => {});
    }
    if (now < this.marketPausedUntil) return;
    const mode = this.modes[this.mode];
    if (now - this.lastCycleStartedAt < mode.intervalMs) return;
    this.cycleTimes = pruneRecent(this.cycleTimes, now);
    if (this.cycleTimes.length >= mode.rpm) return;

    this.lastCycleStartedAt = now;
    if (this.activeCycles >= this.config.agent.maxConcurrent) {
      this.stats.skippedCycles += 1;
      return;
    }
    this.executeCycle().catch(() => {});
  }

  runDemoCycle() {
    if (this.quote && !this.quote.isDemo) return;
    this.lastCycleStartedAt = Date.now();
    this.quote = this.quote ? nextDemoQuote(this.quote) : createDemoQuote();
    this.cycleTimes = pruneRecent([...this.cycleTimes, Date.now()]);
    this.stats.totalCycles += 1;
    this.stats.lastPriceAt = Date.now();
    this.stats.priceLatencyMs = 0;
    const history = generateDemoHistory('1H', this.quote.price);
    const analysis = createDemoAnalysis(this.quote, history, ++this.sequence);
    this.currentAnalysis = analysis;
    this.recordAnalysis(analysis);
    this.stats.lastAnalysisAt = Date.now();
    this.emitState();
  }

  async executeCycle() {
    if (!this.running || this.isDemo) return;
    const now = Date.now();
    this.lastCycleStartedAt = now;
    this.cycleTimes = pruneRecent([...this.cycleTimes, now]);
    this.priceRequestTimes = pruneRecent([...this.priceRequestTimes, now]);
    this.activeCycles += 1;
    const sequence = ++this.sequence;
    const cycleId = crypto.randomUUID();

    try {
      const startedAt = Date.now();
      const quote = await this.market.getQuote();
      this.adoptLiveQuote(quote, Date.now() - startedAt);
      const analysisQuote = this.quote;
      this.stats.totalCycles += 1;
      this.emitState();

      if (!this.apiKey || this.aiBlocked || Date.now() < this.aiPausedUntil) return;
      this.aiRequestTimes = pruneRecent(this.aiRequestTimes);
      if (this.aiRequestTimes.length >= this.modes[this.mode].rpm) return;
      if (this.activeAi >= this.config.agent.maxConcurrent) return;

      this.aiRequestTimes.push(Date.now());
      this.stats.totalAiRequests += 1;
      this.activeAi += 1;
      this.providers.nvidia.status = 'analyzing';
      this.providers.nvidia.error = null;
      this.emitState();

      try {
        const analysis = await this.nvidia.analyze({
          apiKey: this.apiKey,
          quote: analysisQuote,
          history: this.liveHistory,
          settings: this.settings,
          id: cycleId,
          sequence,
        });
        this.aiFailures = 0;
        this.aiPausedUntil = 0;
        this.stats.successfulAiRequests += 1;
        this.stats.totalTokens += analysis.tokens;
        this.stats.lastAnalysisAt = Date.now();
        this.stats.aiLatencyMs = analysis.latencyMs;
        this.providers.nvidia = {
          status: 'online',
          lastSuccessAt: new Date().toISOString(),
          error: null,
        };

        if (!this.currentAnalysis || sequence > this.currentAnalysis.sequence) {
          this.currentAnalysis = analysis;
        }
        this.recordAnalysis(analysis);
        const result = this.alertEngine.evaluate(analysis);
        if (result.triggered && result.alert) {
          this.alerts.unshift(result.alert);
          this.alerts = this.alerts.slice(0, 30);
          const sideLabel = result.alert.side === 'BUY' ? 'entry' : 'exit';
          this.log('signal', `Potential ${sideLabel} signal confirmed`, `${result.alert.title} at $${quote.price.toLocaleString('en-US')} · ${result.alert.side} score ${result.alert.score}/100.`);
          this.emit('alert', result.alert);
        }
      } catch (error) {
        this.handleAiError(error);
      } finally {
        this.activeAi = Math.max(0, this.activeAi - 1);
        if (this.activeAi === 0 && this.providers.nvidia.status === 'analyzing') {
          this.providers.nvidia.status = this.stats.successfulAiRequests > 0 ? 'online' : 'ready';
        }
      }
    } catch (error) {
      this.handleMarketError(error);
    } finally {
      this.activeCycles = Math.max(0, this.activeCycles - 1);
      this.emitState();
    }
  }

  recordAnalysis(analysis) {
    this.analyses.unshift(analysis);
    this.analyses.sort((a, b) => b.sequence - a.sequence);
    this.analyses = this.analyses.slice(0, 60);
  }

  handleMarketError(error) {
    this.stats.failedRequests += 1;
    this.marketFailures += 1;
    const status = error.status || 0;
    const retryMs = status === 429
      ? retryAfterMs(error.retryAfter, 30_000)
      : Math.min(60_000, 5_000 * 2 ** Math.min(this.marketFailures - 1, 4));
    this.marketPausedUntil = Date.now() + retryMs;
    this.providers.coinmarketcap = {
      status: status === 429 ? 'rate_limited' : 'offline',
      lastSuccessAt: this.providers.coinmarketcap.lastSuccessAt,
      error: error.message,
    };
    if (this.marketFailures === 1 || this.marketFailures % 5 === 0) {
      this.log('error', status === 429 ? 'CoinMarketCap rate limit reached' : 'Price check failed', `${error.message} Retrying automatically.`);
    } else {
      this.emitState();
    }
  }

  handleAiError(error) {
    this.stats.failedRequests += 1;
    this.aiFailures += 1;
    const status = error.status || 0;
    if (status === 401 || status === 403) {
      this.aiBlocked = true;
      this.providers.nvidia.status = 'unauthorized';
      this.providers.nvidia.error = 'NVIDIA rejected this API key. Update it in Settings to resume AI checks.';
      this.log('error', 'NVIDIA authentication failed', 'Check the API key in Settings. Price monitoring continues in the background.');
      return;
    }
    if (status === 400 || status === 404) {
      this.aiBlocked = true;
      this.providers.nvidia.status = 'error';
      this.providers.nvidia.error = error.message;
      this.log('error', 'Nemotron configuration error', `${error.message} Check the selected model in Settings.`);
      return;
    }
    const retryMs = status === 429
      ? retryAfterMs(error.retryAfter, Math.min(120_000, 20_000 * this.aiFailures))
      : Math.min(60_000, 5_000 * 2 ** Math.min(this.aiFailures - 1, 4));
    this.aiPausedUntil = Date.now() + retryMs;
    this.providers.nvidia.status = status === 429 ? 'rate_limited' : 'error';
    this.providers.nvidia.error = error.message;
    if (this.aiFailures === 1 || this.aiFailures % 4 === 0) {
      this.log('warning', status === 429 ? 'NVIDIA rate limit reached' : 'Nemotron check failed', `${error.message} AI checks pause briefly; price monitoring continues.`);
    }
  }

  setRunning(running) {
    const next = Boolean(running);
    if (next === this.running) return;
    this.running = next;
    this.lastCycleStartedAt = 0;
    this.log('info', next ? 'Background agent resumed' : 'Background agent paused', next
      ? `Monitoring continues at ${this.modes[this.mode].rpm} requests/min.`
      : 'Scheduled market and AI checks are paused. No trades are ever placed.');
    if (next && !this.initialized) this.initialize();
    else if (next) this.executeCycle().catch(() => {});
    this.emitState();
  }

  setMode(mode) {
    if (!this.modes[mode]) throw new Error('Mode must be low, medium, or high.');
    if (mode === this.mode) return;
    this.mode = mode;
    this.lastCycleStartedAt = 0;
    this.cycleTimes = [];
    this.log('info', `${this.modes[mode].label} mode enabled`, `${this.modes[mode].description} · target ${this.modes[mode].rpm} requests/min.`);
    this.emitState();
  }

  updateSettings(patch) {
    if (patch.buyThreshold !== undefined) {
      this.settings.buyThreshold = clamp(Math.round(Number(patch.buyThreshold) || 75), 50, 95);
    }
    if (patch.sellThreshold !== undefined) {
      this.settings.sellThreshold = clamp(Math.round(Number(patch.sellThreshold) || 75), 50, 95);
    }
    if (patch.confirmationsRequired !== undefined) {
      this.settings.confirmationsRequired = clamp(Math.round(Number(patch.confirmationsRequired) || 2), 1, 5);
    }
    if (patch.cooldownMinutes !== undefined) {
      this.settings.cooldownMinutes = clamp(Math.round(Number(patch.cooldownMinutes) || 15), 1, 180);
    }
    if (['protective', 'balanced', 'patient'].includes(patch.riskProfile)) {
      this.settings.riskProfile = patch.riskProfile;
    }
    this.alertEngine.reset();
    this.log('info', 'Signal rules updated', `Buy ${this.settings.buyThreshold}/100 · Sell ${this.settings.sellThreshold}/100 · ${this.settings.confirmationsRequired} confirmation${this.settings.confirmationsRequired > 1 ? 's' : ''} required.`);
    this.emitState();
  }

  async setNvidiaConfig({ apiKey, model }) {
    if (typeof apiKey === 'string' && apiKey.trim()) {
      const key = apiKey.trim();
      if (key.length < 20 || key.length > 300 || /\s/.test(key)) {
        throw new Error('Enter a valid NVIDIA API key.');
      }
      this.apiKey = key;
      this.keySource = 'session';
    }
    if (typeof model === 'string' && model.trim()) {
      const normalized = model.trim();
      if (!/^[a-zA-Z0-9._/-]{3,120}$/.test(normalized)) throw new Error('Enter a valid NVIDIA model identifier.');
      this.nvidia.options.model = normalized;
    }
    if (!this.apiKey) throw new Error('An NVIDIA API key is required.');
    this.aiBlocked = false;
    this.aiPausedUntil = 0;
    this.aiFailures = 0;
    this.providers.nvidia.status = this.isDemo ? 'demo' : 'ready';
    this.providers.nvidia.error = null;
    this.log('success', 'NVIDIA Nemotron connected', `Using ${this.nvidia.options.model}. Your key is held in server memory only.`);
    this.emitState();
    if (this.running && !this.isDemo) {
      this.lastCycleStartedAt = 0;
      this.executeCycle().catch(() => {});
    }
  }

  clearNvidiaKey() {
    this.apiKey = '';
    this.keySource = null;
    this.aiBlocked = false;
    this.aiPausedUntil = 0;
    this.providers.nvidia.status = this.isDemo ? 'demo' : 'not_configured';
    this.providers.nvidia.error = null;
    this.log('info', 'NVIDIA key disconnected', 'Live AI analysis is paused. Price monitoring remains active.');
    this.emitState();
  }

  async runNow() {
    if (!this.running) throw new Error('Resume the background agent before running a check.');
    if (this.isDemo) {
      this.runDemoCycle();
      return;
    }
    if (this.activeCycles >= this.config.agent.maxConcurrent) {
      const error = new Error('The agent is at concurrency capacity. Try again in a moment.');
      error.status = 429;
      throw error;
    }
    this.lastCycleStartedAt = Date.now();
    await this.executeCycle();
  }

  async getHistory(range = '1D') {
    const normalized = ['1H', '1D', '7D'].includes(range) ? range : '1D';
    const now = Date.now();
    if (this.isDemo || !this.quote) {
      const endPrice = this.quote?.price || 98_642.8;
      return {
        range: normalized,
        points: generateDemoHistory(normalized, endPrice, now),
        source: 'Simulated preview',
        isDemo: true,
      };
    }

    const durations = { '1H': 60 * 60_000, '1D': 24 * 60 * 60_000, '7D': 7 * 24 * 60 * 60_000 };
    let base = [];
    try {
      base = await this.market.getChart(normalized);
    } catch (error) {
      if (!this.liveHistory.length) throw error;
    }
    if (normalized === '1D' && base.length) this.updateDayBounds(base);
    const lastChartTime = base.at(-1)?.timestamp || 0;
    const merged = [...base, ...this.liveHistory.filter((point) => point.timestamp > lastChartTime)]
      .filter((point) => point.timestamp >= now - durations[normalized])
      .sort((a, b) => a.timestamp - b.timestamp);
    return {
      range: normalized,
      points: downsample(merged.length ? merged : this.liveHistory),
      source: 'CoinMarketCap',
      isDemo: false,
    };
  }

  markAlertsRead() {
    this.alerts = this.alerts.map((alert) => ({ ...alert, read: true }));
    this.emitState();
  }

  getState() {
    const now = Date.now();
    this.cycleTimes = pruneRecent(this.cycleTimes, now);
    this.priceRequestTimes = pruneRecent(this.priceRequestTimes, now);
    this.aiRequestTimes = pruneRecent(this.aiRequestTimes, now);
    const mode = this.modes[this.mode];
    const cadenceLimitAt = !this.isDemo && this.cycleTimes.length >= mode.rpm
      ? this.cycleTimes[0] + 60_000
      : 0;
    const nextAt = Math.max(
      this.isDemo ? 0 : this.marketPausedUntil,
      cadenceLimitAt,
      this.lastCycleStartedAt + mode.intervalMs,
    );
    let aiStatus = this.providers.nvidia.status;
    if (aiStatus === 'analyzing' && this.activeAi === 0) aiStatus = 'online';
    if (this.aiPausedUntil > now && aiStatus === 'ready') aiStatus = 'rate_limited';

    return {
      running: this.running,
      initializing: this.initializing,
      reconnecting: this.reconnecting,
      mode: this.mode,
      modeConfig: mode,
      modes: Object.values(this.modes),
      isDemo: this.isDemo,
      demoReason: this.demoReason || null,
      quote: this.quote,
      currentAnalysis: this.currentAnalysis,
      analyses: this.analyses,
      events: this.events.slice(0, 50),
      alerts: this.alerts,
      unreadAlerts: this.alerts.filter((alert) => !alert.read).length,
      pendingConfirmations: this.alertEngine.streak,
      pendingSignalSide: this.alertEngine.streakSide,
      settings: { ...this.settings },
      nvidia: {
        configured: Boolean(this.apiKey),
        keySource: this.keySource,
        keyPreview: this.apiKey ? `••••••••${this.apiKey.slice(-4)}` : null,
        model: this.nvidia.options.model,
        status: aiStatus,
        retryAt: iso(this.aiPausedUntil > now ? this.aiPausedUntil : null),
        lastSuccessAt: this.providers.nvidia.lastSuccessAt,
        error: this.providers.nvidia.error,
      },
      coinmarketcap: {
        keyRequired: false,
        status: this.providers.coinmarketcap.status,
        retryAt: iso(this.marketPausedUntil > now ? this.marketPausedUntil : null),
        lastSuccessAt: this.providers.coinmarketcap.lastSuccessAt,
        error: this.providers.coinmarketcap.error,
      },
      activity: {
        targetRpm: mode.rpm,
        rollingCheckRpm: this.cycleTimes.length,
        rollingPriceRpm: this.priceRequestTimes.length,
        rollingAiRpm: this.aiRequestTimes.length,
        activeCycles: this.activeCycles,
        activeAi: this.activeAi,
        nextCheckAt: this.running && this.initialized ? iso(nextAt) : null,
        uptimeSeconds: Math.floor((now - this.startedAt) / 1000),
        ...this.stats,
      },
      serverTime: new Date(now).toISOString(),
    };
  }
}
