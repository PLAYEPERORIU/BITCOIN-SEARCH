import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Database,
  Info,
  KeyRound,
  Radar,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { cn, timeAgo } from '../lib/format';
import type { AgentEvent, AgentState } from '../types';
import { StatusDot } from './ui';

const eventIcons = {
  info: Info,
  success: CheckCircle2,
  warning: AlertTriangle,
  error: XCircle,
  signal: Radar,
};

export function ActivityFeed({ state, now, onViewAll, onOpenSettings, full = false }: {
  state: AgentState;
  now: number;
  onViewAll?: () => void;
  onOpenSettings: () => void;
  full?: boolean;
}) {
  const events = full ? state.events : state.events.slice(0, 4);
  return (
    <section className={cn('card activity-card', full && 'activity-card-full')}>
      <div className="section-card-header">
        <div><h2>Agent activity</h2><p>System events & provider health</p></div>
        {onViewAll && <button type="button" className="text-button" onClick={onViewAll}>Full log <ArrowRight size={14} /></button>}
      </div>
      <div className="activity-timeline">
        {events.map((event: AgentEvent) => {
          const Icon = eventIcons[event.type] || Info;
          const eventTone = event.type === 'signal' && event.title.toLowerCase().includes('entry') ? 'event-buy' : `event-${event.type}`;
          return (
            <div className="activity-event" key={event.id}>
              <span className={cn('event-icon', eventTone)}><Icon size={14} /></span>
              <div>
                <div className="event-title-row"><strong>{event.title}</strong><time>{timeAgo(event.timestamp, now)}</time></div>
                <p>{event.message}</p>
              </div>
            </div>
          );
        })}
      </div>
      {!full && (
        <div className="provider-health-list">
          <div className="provider-health-row">
            <span className="provider-icon cmc-icon"><Database size={15} /></span>
            <span><strong>CoinMarketCap</strong><small>No API key required</small></span>
            <span className="provider-state"><StatusDot status={state.coinmarketcap.status} />{state.isDemo ? 'Demo' : state.coinmarketcap.status === 'online' ? 'Operational' : state.coinmarketcap.status.replaceAll('_', ' ')}</span>
          </div>
          <button type="button" className="provider-health-row" onClick={onOpenSettings}>
            <span className="provider-icon nvidia-icon">{state.nvidia.configured ? <Sparkles size={15} /> : <KeyRound size={15} />}</span>
            <span><strong>NVIDIA Nemotron</strong><small>{state.nvidia.configured ? 'Private key connected' : 'API key not connected'}</small></span>
            <span className="provider-state"><StatusDot status={state.nvidia.status} />{state.isDemo ? 'Preview' : state.nvidia.configured ? (state.nvidia.status === 'online' || state.nvidia.status === 'analyzing' ? 'Operational' : state.nvidia.status.replaceAll('_', ' ')) : 'Setup needed'}</span>
          </button>
        </div>
      )}
    </section>
  );
}
