import { Bitcoin, Check, Eye, TrendingDown, TrendingUp } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '../lib/format';
import type { SignalAction } from '../types';

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <div className={cn('brand', compact && 'brand-compact')} aria-label="BITCOIN SEARCH">
      <span className="brand-mark"><Bitcoin size={23} strokeWidth={2.5} /></span>
      {!compact && (
        <span className="brand-type">
          <strong>BITCOIN</strong>
          <span>SEARCH</span>
        </span>
      )}
    </div>
  );
}

export function SignalBadge({ action, size = 'normal' }: { action: SignalAction; size?: 'small' | 'normal' }) {
  const Icon = action === 'BUY' ? TrendingUp : action === 'SELL' ? TrendingDown : action === 'WATCH' ? Eye : Check;
  return (
    <span className={cn('signal-badge', `signal-${action.toLowerCase()}`, size === 'small' && 'signal-badge-small')}>
      <Icon size={size === 'small' ? 11 : 13} />
      {action}
    </span>
  );
}

export function Toggle({ checked, onChange, label, disabled = false }: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      className={cn('toggle', checked && 'is-on')}
      onClick={() => onChange(!checked)}
    >
      <span />
    </button>
  );
}

export function StatusDot({ status, pulse = false }: { status: string; pulse?: boolean }) {
  const tone = ['online', 'success', 'ready'].includes(status)
    ? 'positive'
    : ['analyzing', 'connecting'].includes(status)
      ? 'working'
      : ['demo', 'rate_limited', 'warning'].includes(status)
        ? 'warning'
        : ['offline', 'error', 'unauthorized'].includes(status)
          ? 'negative'
          : 'neutral';
  return <span className={cn('status-dot', `dot-${tone}`, pulse && 'dot-pulse')} aria-hidden="true" />;
}

export function ScoreRing({ score, action = 'HOLD', tone, size = 118, ariaLabel = 'Signal score' }: {
  score: number;
  action?: SignalAction;
  tone?: 'buy' | 'sell';
  size?: number;
  ariaLabel?: string;
}) {
  const radius = 45;
  const circumference = 2 * Math.PI * radius;
  const progress = Math.min(100, Math.max(0, score));
  return (
    <div className={cn('score-ring', `ring-${tone || action.toLowerCase()}`)} style={{ width: size, height: size }}>
      <svg viewBox="0 0 108 108" role="img" aria-label={`${ariaLabel} ${score} out of 100`}>
        <circle className="score-ring-track" cx="54" cy="54" r={radius} />
        <circle
          className="score-ring-value"
          cx="54"
          cy="54"
          r={radius}
          strokeDasharray={circumference}
          strokeDashoffset={circumference - (progress / 100) * circumference}
        />
      </svg>
      <div className="score-ring-label">
        <strong>{score}</strong>
        <span>/ 100</span>
      </div>
    </div>
  );
}

export function DualScoreRings({ buyScore, sellScore, size = 92, buyThreshold, sellThreshold }: {
  buyScore: number;
  sellScore: number;
  size?: number;
  buyThreshold?: number;
  sellThreshold?: number;
}) {
  return (
    <div className="dual-score-rings">
      <div className="dual-score-item buy-score-item">
        <ScoreRing score={buyScore} tone="buy" size={size} ariaLabel="Buy setup score" />
        <div><span>BUY SETUP</span>{buyThreshold !== undefined && <small>Alert ≥ {buyThreshold}</small>}</div>
      </div>
      <div className="dual-score-divider" />
      <div className="dual-score-item sell-score-item">
        <ScoreRing score={sellScore} tone="sell" size={size} ariaLabel="Exit risk score" />
        <div><span>EXIT RISK</span>{sellThreshold !== undefined && <small>Alert ≥ {sellThreshold}</small>}</div>
      </div>
    </div>
  );
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cn('card', className)}>{children}</section>;
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('skeleton', className)} />;
}
