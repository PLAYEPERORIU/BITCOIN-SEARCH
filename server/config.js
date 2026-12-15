import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';

const root = process.cwd();
dotenv.config({ path: path.join(root, '.env') });
if (fs.existsSync(path.join(root, '.env.local'))) {
  dotenv.config({ path: path.join(root, '.env.local'), override: true });
}

const integer = (value, fallback) => {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const boolean = (value, fallback) => {
  if (value === undefined) return fallback;
  return String(value).toLowerCase() === 'true';
};

export const MODES = Object.freeze({
  low: { id: 'low', label: 'Low', rpm: 10, intervalMs: 6_000, description: 'Efficient coverage' },
  medium: { id: 'medium', label: 'Medium', rpm: 20, intervalMs: 3_000, description: 'Balanced coverage' },
  high: { id: 'high', label: 'High', rpm: 30, intervalMs: 2_000, description: 'Maximum coverage' },
});

const requestedMode = String(process.env.DEFAULT_MODE || 'low').toLowerCase();
const requestedRisk = String(process.env.RISK_PROFILE || 'balanced').toLowerCase();

export const config = {
  port: integer(process.env.PORT, 3000),
  host: process.env.HOST || '0.0.0.0',
  isProduction: process.env.NODE_ENV === 'production',
  coinmarketcap: {
    quotesUrl: process.env.COINMARKETCAP_API_URL,
    chartUrl: process.env.COINMARKETCAP_CHART_URL,
    bitcoinId: process.env.COINMARKETCAP_BITCOIN_ID || '1',
    convertId: process.env.COINMARKETCAP_USD_CONVERT_ID || '2781',
    timeoutMs: 8_000,
  },
  nvidia: {
    apiKey: process.env.NVIDIA_API_KEY?.trim() || '',
    baseUrl: process.env.NVIDIA_BASE_URL || 'https://integrate.api.nvidia.com/v1',
    model: process.env.NVIDIA_MODEL || 'nvidia/llama-3.3-nemotron-super-49b-v1',
    timeoutMs: integer(process.env.REQUEST_TIMEOUT_MS, 35_000),
  },
  agent: {
    defaultMode: MODES[requestedMode] ? requestedMode : 'low',
    autostart: boolean(process.env.AUTOSTART_MONITOR, true),
    maxConcurrent: Math.max(1, Math.min(8, integer(process.env.MAX_CONCURRENT_REQUESTS, 8))),
    demoFallback: boolean(process.env.DEMO_FALLBACK, !process.env.NODE_ENV),
  },
  defaults: {
    buyThreshold: Math.max(50, Math.min(95, integer(process.env.BUY_SCORE_THRESHOLD, 75))),
    sellThreshold: Math.max(50, Math.min(95, integer(process.env.SELL_SCORE_THRESHOLD, 75))),
    confirmationsRequired: Math.max(1, Math.min(5, integer(process.env.SIGNAL_CONFIRMATIONS_REQUIRED ?? process.env.SELL_CONFIRMATIONS_REQUIRED, 2))),
    cooldownMinutes: Math.max(1, Math.min(180, integer(process.env.ALERT_COOLDOWN_MINUTES, 15))),
    riskProfile: ['protective', 'balanced', 'patient'].includes(requestedRisk) ? requestedRisk : 'balanced',
  },
};
