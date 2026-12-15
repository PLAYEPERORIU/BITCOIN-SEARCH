import {
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  Bitcoin,
  CircleDollarSign,
  FlaskConical,
  LoaderCircle,
  RefreshCw,
  TrendingUp,
  X,
} from 'lucide-react';
import { ActivityFeed } from '../components/ActivityFeed';
import { AgentBar } from '../components/AgentBar';
import { DecisionsTable, ViewAllButton } from '../components/DecisionsTable';
import { PriceChart } from '../components/PriceChart';
import { SignalCard } from '../components/SignalCard';
import { Skeleton } from '../components/ui';
import { cn, formatCompactUsd, formatNumber, formatPercent, formatUsd } from '../lib/format';
import type { AgentState, Analysis, ChartRange, MarketHistory, MonitoringMode } from '../types';

function MiniSparkline({ values }: { values: number[] }) {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const spread = max - min || 1;
  const path = values.map((value, index) => `${index === 0 ? 'M' : 'L'} ${(index / (values.length - 1)) * 96} ${28 - ((value - min) / spread) * 24}`).join(' ');
  return <svg className="mini-sparkline" viewBox="0 0 96 32" aria-hidden="true"><path d={path} /></svg>;
}

export function DashboardSkeleton() {
  return (
    <div className="page-container">
      <div className="page-header"><div><Skeleton className="line-skeleton eyebrow-skeleton" /><Skeleton className="title-skeleton" /><Skeleton className="line-skeleton wide" /></div></div>
      <Skeleton className="agent-bar-skeleton" />
      <div className="kpi-grid">{Array.from({ length: 4 }, (_, index) => <Skeleton key={index} className="kpi-skeleton" />)}</div>
      <div className="overview-main-grid"><Skeleton className="main-panel-skeleton" /><Skeleton className="main-panel-skeleton" /></div>
    </div>
  );
}

export function OverviewPage({ state, now, busy, error, onDismissError, history, historyLoading, historyError, range, onRangeChange, onRetryHistory, onControl, onMode, onAnalyze, onRetryFeed, onSelectAnalysis, onOpenSettings, onNavigate }: {
  state: AgentState;
  now: number;
  busy: string | null;
  error: string | null;
  onDismissError: () => void;
  history: MarketHistory | null;
  historyLoading: boolean;
  historyError: string | null;
  range: ChartRange;
  onRangeChange: (range: ChartRange) => void;
  onRetryHistory: () => void;
  onControl: (running: boolean) => void;
  onMode: (mode: MonitoringMode) => void;
  onAnalyze: () => void;
  onRetryFeed: () => void;
  onSelectAnalysis: (analysis: Analysis) => void;
  onOpenSettings: () => void;
  onNavigate: (page: 'signals' | 'logs') => void;
}) {
  const quote = state.quote;
  const dayOpen = quote ? quote.price / (1 + quote.change24h / 100) : 0;
  const dayChangeUsd = quote ? quote.price - dayOpen : 0;
  const rangePosition = quote && quote.high24h > quote.low24h
    ? Math.min(100, Math.max(0, ((quote.price - quote.low24h) / (quote.high24h - quote.low24h)) * 100))
    : 50;
  const volumeToCap = quote?.marketCap ? (quote.volume24h / quote.marketCap) * 100 : 0;
  const sparkValues = history?.points.slice(-28).map((point) => point.price) || [];

  return (
    <div className="page-container page-enter">
      <div className="page-header overview-page-header">
        <div>
          <div className="eyebrow"><span className="eyebrow-line" /> ALWAYS-ON BITCOIN INTELLIGENCE</div>
          <h1>Bitcoin, watched <span>around the clock.</span></h1>
          <p>Live market data meets two-sided Nemotron reasoning — so potential entries and exits never go unnoticed.</p>
        </div>
        <div className="market-open-badge"><span className="market-open-icon"><Bitcoin size={17} /></span><div><span>BITCOIN MARKET</span><strong>Open 24 / 7</strong></div></div>
      </div>

      {state.isDemo && (
        <div className="demo-banner" role="status">
          <span className="demo-banner-icon"><FlaskConical size={18} /></span>
          <div><strong>Preview mode — simulated market data</strong><span>CoinMarketCap is unreachable from this server. Prices and insights marked DEMO are illustrative; live BUY and SELL alerts are disabled.</span></div>
          <button type="button" className="button button-demo" onClick={onRetryFeed} disabled={busy === 'retry' || state.reconnecting}>
            {busy === 'retry' || state.reconnecting ? <LoaderCircle size={14} className="spin" /> : <RefreshCw size={14} />} Retry live feed
          </button>
        </div>
      )}
      {error && <div className="error-banner" role="alert"><span>{error}</span><button type="button" onClick={onDismissError} aria-label="Dismiss error"><X size={16} /></button></div>}

      <AgentBar state={state} now={now} busy={busy} onControl={onControl} onMode={onMode} onAnalyze={onAnalyze} />

      <div className="kpi-grid">
        <section className="card kpi-card price-kpi">
          <div className="kpi-top"><span>BITCOIN PRICE</span><span className="kpi-icon orange"><Bitcoin size={17} /></span></div>
          <div className="kpi-value-row"><strong className="kpi-value price-value">{formatUsd(quote?.price)}</strong><MiniSparkline values={sparkValues} /></div>
          <div className="kpi-bottom">
            <span className={cn('change-chip', (quote?.change24h || 0) >= 0 ? 'positive' : 'negative')}>
              {(quote?.change24h || 0) >= 0 ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}{formatPercent(quote?.change24h)}
            </span>
            <span>Past 24 hours</span>
          </div>
        </section>
        <section className="card kpi-card range-kpi">
          <div className="kpi-top"><span>24H PRICE RANGE</span><span className="kpi-icon green"><TrendingUp size={17} /></span></div>
          <div className="range-kpi-values"><strong>{formatUsd(quote?.low24h, 0)}</strong><span>—</span><strong>{formatUsd(quote?.high24h, 0)}</strong></div>
          <div className="day-range-track" title={quote ? `BTC is at ${rangePosition.toFixed(0)}% of its 24h range` : undefined}><i style={{ width: `${rangePosition}%` }} /><b style={{ left: `${rangePosition}%` }} /></div>
          <div className="kpi-bottom range-caption"><span>{formatUsd(dayChangeUsd, 0)} today</span><span>{rangePosition.toFixed(0)}% of range</span></div>
        </section>
        <section className="card kpi-card">
          <div className="kpi-top"><span>MARKET CAP</span><span className="kpi-icon blue"><CircleDollarSign size={17} /></span></div>
          <strong className="kpi-value">{formatCompactUsd(quote?.marketCap)}</strong>
          <div className="kpi-bottom"><span className="rank-badge">#1</span><span>{formatNumber((quote?.circulatingSupply || 0) / 1_000_000, 2)}M BTC circulating</span></div>
        </section>
        <section className="card kpi-card">
          <div className="kpi-top"><span>24H VOLUME</span><span className="kpi-icon violet"><BarChart3 size={17} /></span></div>
          <strong className="kpi-value">{formatCompactUsd(quote?.volume24h)}</strong>
          <div className="kpi-bottom"><span>{volumeToCap.toFixed(2)}% Vol / MCap</span><i>·</i><span className={(quote?.change7d || 0) >= 0 ? 'text-positive' : 'text-negative'}>{formatPercent(quote?.change7d)} 7d</span></div>
        </section>
      </div>

      <div className="overview-main-grid">
        <PriceChart history={history} range={range} onRangeChange={onRangeChange} loading={historyLoading} error={historyError} onRetry={onRetryHistory} live={state.running && state.coinmarketcap.status === 'online'} isDemo={state.isDemo} />
        <SignalCard state={state} now={now} onOpenAnalysis={() => state.currentAnalysis && onSelectAnalysis(state.currentAnalysis)} onOpenSettings={onOpenSettings} />
      </div>

      <div className="overview-bottom-grid">
        <section className="card recent-card">
          <div className="section-card-header">
            <div><div className="section-title-line"><h2>Recent decisions</h2>{state.isDemo && <span className="demo-mini-badge">DEMO</span>}</div><p>Every check, explained by Nemotron</p></div>
            <ViewAllButton onClick={() => onNavigate('signals')} />
          </div>
          <DecisionsTable analyses={state.analyses} now={now} onSelect={onSelectAnalysis} limit={5} compact />
        </section>
        <ActivityFeed state={state} now={now} onViewAll={() => onNavigate('logs')} onOpenSettings={onOpenSettings} />
      </div>
    </div>
  );
}
