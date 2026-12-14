import { BellRing, Download, Info, Radar, ShieldCheck, SlidersHorizontal } from 'lucide-react';
import { useState } from 'react';
import { DecisionsTable, filterAnalyses } from '../components/DecisionsTable';
import { ScoreRing, SignalBadge } from '../components/ui';
import { cn, downloadCsv, formatFullDate, formatUsd } from '../lib/format';
import type { AgentState, Analysis, SignalAction } from '../types';

export function SignalsPage({ state, now, onSelectAnalysis }: { state: AgentState; now: number; onSelectAnalysis: (analysis: Analysis) => void }) {
  const [filter, setFilter] = useState<'ALL' | SignalAction>('ALL');
  const filtered = filterAnalyses(state.analyses, filter);
  const current = state.currentAnalysis;

  const exportDecisions = () => {
    downloadCsv(`bitcoin-search-decisions-${new Date().toISOString().slice(0, 10)}.csv`, [
      ['Timestamp (UTC)', 'BTC Price (USD)', 'Decision', 'Exit Risk', 'Confidence (%)', 'Headline', 'Summary', 'Demo'],
      ...filtered.map((item) => [new Date(item.createdAt).toISOString(), item.price, item.action, item.sellScore, item.confidence, item.headline, item.summary, item.isDemo ? 'YES' : 'NO']),
    ]);
  };

  return (
    <div className="page-container page-enter">
      <div className="page-header standard-page-header">
        <div><div className="eyebrow"><span className="eyebrow-line" /> DECISION INTELLIGENCE</div><h1>Live signals</h1><p>A transparent record of every Nemotron assessment and confirmed exit alert.</p></div>
        <button type="button" className="button button-secondary" onClick={exportDecisions} disabled={!filtered.length}><Download size={15} /> Export CSV</button>
      </div>
      <div className="signal-summary-grid">
        <section className="card signal-summary-card current-stance-card">
          <div><span className="summary-card-label">CURRENT STANCE</span><div className="stance-value">{current ? <><SignalBadge action={current.action} /><strong>{current.headline}</strong></> : <strong>Waiting for live AI analysis</strong>}</div><small>{state.isDemo ? 'Simulated preview only' : state.nvidia.configured ? 'Latest completed Nemotron check' : 'Connect a NVIDIA key to begin'}</small></div>
          {current && <ScoreRing score={current.sellScore} action={current.action} size={82} />}
        </section>
        <section className="card signal-summary-card">
          <span className="summary-card-icon red"><BellRing size={19} /></span>
          <div><span className="summary-card-label">CONFIRMED SELL ALERTS</span><strong className="summary-big-number">{state.alerts.length}</strong><small>This server session · {state.settings.cooldownMinutes}m cooldown</small></div>
        </section>
        <section className="card signal-summary-card">
          <span className="summary-card-icon orange"><SlidersHorizontal size={19} /></span>
          <div><span className="summary-card-label">ACTIVE EXIT RULE</span><strong className="summary-big-number">{state.settings.sellThreshold}<small>/100</small></strong><small>{state.settings.confirmationsRequired} consecutive {state.settings.confirmationsRequired === 1 ? 'check' : 'checks'} · {state.settings.riskProfile} profile</small></div>
        </section>
      </div>

      {state.alerts.length > 0 && (
        <section className="confirmed-alerts-section">
          <div className="subsection-heading"><Radar size={17} /><h2>Confirmed exit alerts</h2><span>{state.alerts.length}</span></div>
          <div className="alert-cards-list">
            {state.alerts.slice(0, 5).map((alert) => {
              const matching = state.analyses.find((item) => item.id === alert.analysisId);
              return (
                <button type="button" className="confirmed-alert-card" key={alert.id} onClick={() => matching && onSelectAnalysis(matching)} disabled={!matching}>
                  <span className="alert-pulse"><BellRing size={18} /></span>
                  <div><strong>{alert.message}</strong><p>{alert.summary}</p><small>{formatFullDate(alert.createdAt)} · BTC at {formatUsd(alert.price)}</small></div>
                  <span className="alert-score"><strong>{alert.sellScore}</strong><small>EXIT RISK</small></span>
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
            {(['ALL', 'HOLD', 'WATCH', 'SELL'] as const).map((item) => (
              <button type="button" key={item} className={cn(filter === item && 'active', item === 'SELL' && 'sell-filter')} onClick={() => setFilter(item)}>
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
        <div><strong>How to read decisions</strong><span><b className="text-positive">HOLD</b> No confirmed exit setup <i>·</i> <b className="text-warning">WATCH</b> Elevated risk, awaiting confirmation <i>·</i> <b className="text-negative">SELL</b> Meets your exit threshold; still requires consecutive checks before an alert.</span></div>
        <ShieldCheck size={18} />
      </div>
    </div>
  );
}
