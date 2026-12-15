import { BellRing, Download, Info, Radar, ShieldCheck, SlidersHorizontal, TrendingUp } from 'lucide-react';
import { useState } from 'react';
import { DecisionsTable, filterAnalyses } from '../components/DecisionsTable';
import { DualScoreRings, SignalBadge } from '../components/ui';
import { cn, downloadCsv, formatFullDate, formatUsd } from '../lib/format';
import type { AgentState, Analysis, SignalAction } from '../types';

export function SignalsPage({ state, now, onSelectAnalysis }: { state: AgentState; now: number; onSelectAnalysis: (analysis: Analysis) => void }) {
  const [filter, setFilter] = useState<'ALL' | SignalAction>('ALL');
  const filtered = filterAnalyses(state.analyses, filter);
  const current = state.currentAnalysis;
  const buyAlerts = state.alerts.filter((alert) => alert.side === 'BUY').length;
  const sellAlerts = state.alerts.length - buyAlerts;

  const exportDecisions = () => {
    downloadCsv(`bitcoin-search-decisions-${new Date().toISOString().slice(0, 10)}.csv`, [
      ['Timestamp (UTC)', 'BTC Price (USD)', 'Decision', 'Buy Setup', 'Exit Risk', 'Confidence (%)', 'Headline', 'Summary', 'Demo'],
      ...filtered.map((item) => [new Date(item.createdAt).toISOString(), item.price, item.action, item.buyScore, item.sellScore, item.confidence, item.headline, item.summary, item.isDemo ? 'YES' : 'NO']),
    ]);
  };

  return (
    <div className="page-container page-enter">
      <div className="page-header standard-page-header">
        <div><div className="eyebrow"><span className="eyebrow-line" /> TWO-SIDED DECISION INTELLIGENCE</div><h1>Live buy & sell signals</h1><p>Every Nemotron entry and exit assessment, with transparent evidence and confirmed alerts.</p></div>
        <button type="button" className="button button-secondary" onClick={exportDecisions} disabled={!filtered.length}><Download size={15} /> Export CSV</button>
      </div>
      <div className="signal-summary-grid">
        <section className="card signal-summary-card current-stance-card">
          <div><span className="summary-card-label">CURRENT STANCE</span><div className="stance-value">{current ? <><SignalBadge action={current.action} /><strong>{current.headline}</strong></> : <strong>Waiting for live AI analysis</strong>}</div><small>{state.isDemo ? 'Simulated preview only' : state.nvidia.configured ? 'Latest completed Nemotron check' : 'Connect an NVIDIA key to begin'}</small></div>
          {current && <DualScoreRings buyScore={current.buyScore} sellScore={current.sellScore} size={68} />}
        </section>
        <section className="card signal-summary-card">
          <span className="summary-card-icon dual"><BellRing size={19} /></span>
          <div><span className="summary-card-label">CONFIRMED TRADE ALERTS</span><strong className="summary-big-number">{state.alerts.length}</strong><small><b className="text-positive">{buyAlerts} BUY</b> · <b className="text-negative">{sellAlerts} SELL</b> · {state.settings.cooldownMinutes}m per-side cooldown</small></div>
        </section>
        <section className="card signal-summary-card">
          <span className="summary-card-icon orange"><SlidersHorizontal size={19} /></span>
          <div><span className="summary-card-label">BUY / SELL THRESHOLDS</span><strong className="summary-big-number threshold-pair"><em>{state.settings.buyThreshold}</em><i>/</i><em>{state.settings.sellThreshold}</em></strong><small>{state.settings.confirmationsRequired} consecutive {state.settings.confirmationsRequired === 1 ? 'check' : 'checks'} · {state.settings.riskProfile} profile</small></div>
        </section>
      </div>

      {state.alerts.length > 0 && (
        <section className="confirmed-alerts-section">
          <div className="subsection-heading"><Radar size={17} /><h2>Confirmed entry & exit alerts</h2><span>{state.alerts.length}</span></div>
          <div className="alert-cards-list">
            {state.alerts.slice(0, 6).map((alert) => {
              const matching = state.analyses.find((item) => item.id === alert.analysisId);
              const isBuy = alert.side === 'BUY';
              return (
                <button type="button" className={cn('confirmed-alert-card', isBuy ? 'confirmed-alert-buy' : 'confirmed-alert-sell')} key={alert.id} onClick={() => matching && onSelectAnalysis(matching)} disabled={!matching}>
                  <span className="alert-pulse">{isBuy ? <TrendingUp size={18} /> : <BellRing size={18} />}</span>
                  <div><span className={cn('alert-side-label', isBuy ? 'text-positive' : 'text-negative')}>{isBuy ? 'BUY · ENTRY SIGNAL' : 'SELL · EXIT SIGNAL'}</span><strong>{alert.message}</strong><p>{alert.summary}</p><small>{formatFullDate(alert.createdAt)} · BTC at {formatUsd(alert.price)}</small></div>
                  <span className="alert-score"><strong>{alert.score}</strong><small>{isBuy ? 'BUY SETUP' : 'EXIT RISK'}</small></span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      <section className="card full-decisions-card">
        <div className="section-card-header decisions-page-header">
          <div><h2>Decision history</h2><p>Latest {state.analyses.length} checks retained in this session</p></div>
          <div className="filter-tabs" role="group" aria-label="Filter decisions">
            {(['ALL', 'BUY', 'HOLD', 'WATCH', 'SELL'] as const).map((item) => (
              <button type="button" key={item} className={cn(filter === item && 'active', item === 'SELL' && 'sell-filter', item === 'BUY' && 'buy-filter')} onClick={() => setFilter(item)}>
                {item === 'ALL' ? 'All checks' : item}
                <span>{item === 'ALL' ? state.analyses.length : state.analyses.filter((analysis) => analysis.action === item).length}</span>
              </button>
            ))}
          </div>
        </div>
        <DecisionsTable analyses={filtered} now={now} onSelect={onSelectAnalysis} emptyMessage={filter === 'ALL' ? undefined : `No ${filter} decisions have been recorded in this session.`} />
      </section>
      <div className="signal-legend card">
        <Info size={16} />
        <div><strong>How to read decisions</strong><span><b className="text-positive">BUY</b> Entry setup meets your threshold <i>·</i> <b className="text-hold">HOLD</b> No confirmed edge <i>·</i> <b className="text-warning">WATCH</b> Setup developing or evidence conflicts <i>·</i> <b className="text-negative">SELL</b> Exit risk meets your threshold. Actionable signals still require consecutive checks.</span></div>
        <ShieldCheck size={18} />
      </div>
    </div>
  );
}
