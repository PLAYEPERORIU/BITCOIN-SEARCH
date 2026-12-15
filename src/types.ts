export type MonitoringMode = 'low' | 'medium' | 'high';
export type SignalAction = 'BUY' | 'HOLD' | 'WATCH' | 'SELL';
export type AlertSide = 'BUY' | 'SELL';
export type ChartRange = '1H' | '1D' | '7D';
export type PageId = 'overview' | 'signals' | 'history' | 'logs';

export interface ModeConfig {
  id: MonitoringMode;
  label: string;
  rpm: number;
  intervalMs: number;
  description: string;
}

export interface BitcoinQuote {
  assetId: number;
  symbol: string;
  name: string;
  currency: string;
  price: number;
  change1h: number;
  change24h: number;
  change7d: number;
  marketCap: number;
  volume24h: number;
  circulatingSupply: number;
  high24h: number;
  low24h: number;
  has24hRange?: boolean;
  timestamp: number;
  source: string;
  isDemo: boolean;
}

export interface SignalFactor {
  name: string;
  sentiment: 'bullish' | 'bearish' | 'neutral';
  detail: string;
}

export interface Analysis {
  id: string;
  sequence: number;
  createdAt: string;
  marketTimestamp: number;
  price: number;
  action: SignalAction;
  buyScore: number;
  sellScore: number;
  confidence: number;
  headline: string;
  summary: string;
  factors: SignalFactor[];
  invalidation: string;
  latencyMs: number;
  tokens: number;
  model: string;
  isDemo: boolean;
}

export interface AgentEvent {
  id: string;
  timestamp: string;
  type: 'info' | 'success' | 'warning' | 'error' | 'signal';
  title: string;
  message: string;
}

export interface SignalAlert {
  id: string;
  side: AlertSide;
  createdAt: string;
  title: string;
  message: string;
  summary: string;
  price: number;
  score: number;
  buyScore: number;
  sellScore: number;
  confidence: number;
  analysisId: string;
  read: boolean;
}

export interface AgentSettings {
  buyThreshold: number;
  sellThreshold: number;
  confirmationsRequired: number;
  cooldownMinutes: number;
  riskProfile: 'protective' | 'balanced' | 'patient';
}

export interface AgentState {
  running: boolean;
  initializing: boolean;
  reconnecting: boolean;
  mode: MonitoringMode;
  modeConfig: ModeConfig;
  modes: ModeConfig[];
  isDemo: boolean;
  demoReason: string | null;
  quote: BitcoinQuote | null;
  currentAnalysis: Analysis | null;
  analyses: Analysis[];
  events: AgentEvent[];
  alerts: SignalAlert[];
  unreadAlerts: number;
  pendingConfirmations: number;
  pendingSignalSide: AlertSide | null;
  settings: AgentSettings;
  nvidia: {
    configured: boolean;
    keySource: 'environment' | 'session' | null;
    keyPreview: string | null;
    model: string;
    status: string;
    retryAt: string | null;
    lastSuccessAt: string | null;
    error: string | null;
  };
  coinmarketcap: {
    keyRequired: false;
    status: string;
    retryAt: string | null;
    lastSuccessAt: string | null;
    error: string | null;
  };
  activity: {
    targetRpm: number;
    rollingCheckRpm: number;
    rollingPriceRpm: number;
    rollingAiRpm: number;
    activeCycles: number;
    activeAi: number;
    nextCheckAt: string | null;
    uptimeSeconds: number;
    totalCycles: number;
    totalAiRequests: number;
    successfulAiRequests: number;
    failedRequests: number;
    skippedCycles: number;
    totalTokens: number;
    lastPriceAt: number | null;
    lastAnalysisAt: number | null;
    priceLatencyMs: number | null;
    aiLatencyMs: number | null;
  };
  serverTime: string;
}

export interface HistoryPoint {
  timestamp: number;
  price: number;
}

export interface MarketHistory {
  range: ChartRange;
  points: HistoryPoint[];
  source: string;
  isDemo: boolean;
}
