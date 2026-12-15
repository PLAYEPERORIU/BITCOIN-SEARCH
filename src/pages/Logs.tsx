import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock3,
  Cpu,
  Database,
  Download,
  Info,
  Radar,
  Sparkles,
  XCircle,
  Zap,
} from 'lucide-react';
import { useState } from 'react';
import { StatusDot } from '../components/ui';
import { cn, downloadCsv, formatClock, formatDuration, formatNumber, timeAgo } from '../lib/format';
import type { AgentState } from '../types';

const icons = { info: Info, success: CheckCircle2, warning: AlertTriangle, error: XCircle, signal: Radar };

export function LogsPage({ state, now, onOpenSettings }: { state: AgentState; now: number; onOpenSettings: () => void }) {
  const [filter, setFilter] = useState<'all' | 'issues' | 'signals'>('all');
  const events = state.events.filter((event) => filter === 'all' || (filter === 'issues' ? ['warning', 'error'].includes(event.type) : event.type === 'signal'));
  const successRate = state.activity.totalAiRequests
    ? (state.activity.successfulAiRequests / state.activity.totalAiRequests) * 100
    : 0;
  const exportLogs = () => downloadCsv(`bitcoin-search-agent-log-${new Date().toISOString().slice(0, 10)}.csv`, [
    ['Timestamp (UTC)', 'Type', 'Event', 'Details'],
    ...events.map((event) => [event.timestamp, event.type.toUpperCase(), event.title, event.message]),
  ]);

  return (
    <div className="page-container page-enter">
      <div className="page-header standard-page-header">
        <div><div className="eyebrow"><span className="eyebrow-line" /> SYSTEM OBSERVABILITY</div><h1>Agent log</h1><p>Provider health, scheduler activity, and every important background event.</p></div>
        <button type="button" className="button button-secondary" onClick={exportLogs} disabled={!events.length}><Download size={15} /> Download log</button>
      </div>
      <div className="system-status-grid">
        <section className="card system-status-card">
          <div className="system-card-top"><span className="provider-icon cmc-icon"><Database size={18} /></span><span className="system-health-pill"><StatusDot status={state.coinmarketcap.status} pulse={state.coinmarketcap.status === 'online'} />{state.isDemo ? 'Demo feed' : state.coinmarketcap.status.replaceAll('_', ' ')}</span></div>
          <h2>CoinMarketCap</h2><p>Bitcoin public web quote</p>
          <div className="system-card-meta"><span>Latency <strong>{state.activity.priceLatencyMs !== null ? `${state.activity.priceLatencyMs}ms` : '—'}</strong></span><span>Updated <strong>{timeAgo(state.activity.lastPriceAt, now)}</strong></span></div>
        </section>
        <button type="button" className="card system-status-card is-clickable" onClick={onOpenSettings}>
          <div className="system-card-top"><span className="provider-icon nvidia-icon"><Sparkles size={18} /></span><span className="system-health-pill"><StatusDot status={state.nvidia.status} pulse={state.nvidia.status === 'analyzing'} />{state.isDemo ? 'Simulated' : state.nvidia.status.replaceAll('_', ' ')}</span></div>
          <h2>NVIDIA Nemotron</h2><p className="truncate-text">{state.nvidia.model}</p>
          <div className="system-card-meta"><span>AI latency <strong>{state.activity.aiLatencyMs !== null ? `${(state.activity.aiLatencyMs / 1000).toFixed(2)}s` : '—'}</strong></span><span>Key <strong>{state.nvidia.configured ? 'Connected' : 'Required'}</strong></span></div>
        </button>
        <section className="card system-status-card">
          <div className="system-card-top"><span className="provider-icon scheduler-icon"><Zap size={18} /></span><span className="system-health-pill"><StatusDot status={state.running ? 'online' : 'paused'} pulse={state.running} />{state.running ? 'Scheduled' : 'Paused'}</span></div>
          <h2>{state.modeConfig.label} mode <span>· {state.modeConfig.rpm} rpm</span></h2><p>Rolling-window rate limiter</p>
          <div className="system-card-meta"><span>Uptime <strong>{formatDuration(state.activity.uptimeSeconds)}</strong></span><span>In flight <strong>{state.activity.activeCycles}</strong></span></div>
        </section>
      </div>
      <section className="card usage-strip">
        <div><span className="usage-icon"><Activity size={16} /></span><span>Total checks<strong>{formatNumber(state.activity.totalCycles)}</strong></span></div>
        <div><span className="usage-icon"><Cpu size={16} /></span><span>Nemotron requests<strong>{formatNumber(state.activity.totalAiRequests)}</strong></span></div>
        <div><span className="usage-icon"><CheckCircle2 size={16} /></span><span>AI success rate<strong>{state.activity.totalAiRequests ? `${successRate.toFixed(1)}%` : '—'}</strong></span></div>
        <div><span className="usage-icon"><Sparkles size={16} /></span><span>Tokens processed<strong>{formatNumber(state.activity.totalTokens)}</strong></span></div>
        <div><span className="usage-icon"><Clock3 size={16} /></span><span>Capacity skips<strong>{formatNumber(state.activity.skippedCycles)}</strong></span></div>
      </section>
      <section className="card log-stream-card">
        <div className="section-card-header">
          <div><div className="section-title-line"><h2>Event stream</h2>{state.running && <span className="streaming-badge"><i /> LIVE</span>}</div><p>Newest events appear first · session memory</p></div>
          <div className="filter-tabs" role="group" aria-label="Filter agent events">
            <button type="button" className={filter === 'all' ? 'active' : ''} onClick={() => setFilter('all')}>All events</button>
            <button type="button" className={filter === 'issues' ? 'active' : ''} onClick={() => setFilter('issues')}>Warnings & errors</button>
            <button type="button" className={filter === 'signals' ? 'active' : ''} onClick={() => setFilter('signals')}>Signals</button>
          </div>
        </div>
        <div className="full-event-list">
          {events.length ? events.map((event) => {
            const Icon = icons[event.type] || Info;
            const eventTone = event.type === 'signal' && event.title.toLowerCase().includes('entry') ? 'event-buy' : `event-${event.type}`;
            return (
              <div className="full-event-row" key={event.id}>
                <time><strong>{formatClock(event.timestamp)}</strong><span>{timeAgo(event.timestamp, now)}</span></time>
                <span className={cn('event-icon', eventTone)}><Icon size={15} /></span>
                <div><strong>{event.title}</strong><p>{event.message}</p></div>
                <span className={cn('event-type-label', eventTone)}>{event.type}</span>
              </div>
            );
          }) : <div className="table-empty"><Radar size={22} /><strong>No events match this filter</strong><p>New background events will appear here automatically.</p></div>}
        </div>
      </section>
    </div>
  );
}
