import { ArrowRight, ChevronRight, Inbox } from 'lucide-react';
import { cn, formatClock, formatUsd, timeAgo } from '../lib/format';
import type { Analysis, SignalAction } from '../types';
import { SignalBadge } from './ui';

function DualScoreCell({ buyScore, sellScore }: { buyScore: number; sellScore: number }) {
  return (
    <div className="table-dual-score" aria-label={`Buy score ${buyScore}, sell score ${sellScore}`}>
      <span className="table-buy-score"><b>B</b><i><em style={{ width: `${buyScore}%` }} /></i><strong>{buyScore}</strong></span>
      <span className="table-sell-score"><b>S</b><i><em style={{ width: `${sellScore}%` }} /></i><strong>{sellScore}</strong></span>
    </div>
  );
}

export function DecisionsTable({ analyses, now, onSelect, limit, compact = false, emptyMessage = 'Nemotron BUY, HOLD, WATCH, and SELL decisions will appear here after the first live analysis.' }: {
  analyses: Analysis[];
  now: number;
  onSelect: (analysis: Analysis) => void;
  limit?: number;
  compact?: boolean;
  emptyMessage?: string;
}) {
  const visible = typeof limit === 'number' ? analyses.slice(0, limit) : analyses;
  return (
    <div className={cn('decisions-table-wrap', compact && 'is-compact')}>
      {visible.length ? (
        <table className="decisions-table">
          <thead>
            <tr>
              <th>Time</th>
              <th>BTC price</th>
              <th>Decision</th>
              {!compact && <th className="rationale-column">Assessment</th>}
              <th>Buy / Sell</th>
              <th className="confidence-column">Confidence</th>
              <th aria-label="Open details" />
            </tr>
          </thead>
          <tbody>
            {visible.map((analysis) => (
              <tr key={analysis.id} onClick={() => onSelect(analysis)}>
                <td><div className="table-time"><strong>{formatClock(analysis.createdAt, false)}</strong><span>{timeAgo(analysis.createdAt, now)}</span></div></td>
                <td><span className="mono-price">{formatUsd(analysis.price)}</span></td>
                <td><SignalBadge action={analysis.action} size="small" /></td>
                {!compact && <td className="rationale-column"><span className="rationale-text">{analysis.headline}</span></td>}
                <td><DualScoreCell buyScore={analysis.buyScore} sellScore={analysis.sellScore} /></td>
                <td className="confidence-column"><span className="confidence-value">{analysis.confidence}%</span></td>
                <td><button type="button" className="row-open" aria-label={`Open ${analysis.action} analysis from ${formatClock(analysis.createdAt)}`} onClick={(event) => { event.stopPropagation(); onSelect(analysis); }}><ChevronRight size={16} /></button></td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="table-empty">
          <span><Inbox size={22} /></span>
          <strong>No decisions in this view</strong>
          <p>{emptyMessage}</p>
        </div>
      )}
    </div>
  );
}

export function filterAnalyses(analyses: Analysis[], filter: 'ALL' | SignalAction) {
  return filter === 'ALL' ? analyses : analyses.filter((analysis) => analysis.action === filter);
}

export function ViewAllButton({ onClick, label = 'View all' }: { onClick: () => void; label?: string }) {
  return <button type="button" className="text-button" onClick={onClick}>{label} <ArrowRight size={14} /></button>;
}
