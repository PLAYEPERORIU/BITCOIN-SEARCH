import { Bitcoin, Check, Eye, TriangleAlert } from 'lucide-react';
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
  const Icon = action === 'HOLD' ? Check : action === 'WATCH' ? Eye : TriangleAlert;
  return (
    <span className={cn('signal-badge', `signal-${action.toLowerCase()}`, size === 'small' && 'signal-badge-small')}>
      <Icon size={size === 'small' ? 11 : 13} className={action === 'WATCH' ? 'watch-icon' : ''} />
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

export function ScoreRing({ score, action, size = 118 }: { score: number; action: SignalAction; size?: number }) {
  const radius = 45;
  const circumference = 2 * Math.PI * radius;
  const progress = Math.min(100, Math.max(0, score));
  return (
    <div className={cn('score-ring', `ring-${action.toLowerCase()}`)} style={{ width: size, height: size }}>
      <svg viewBox="0 0 108 108" role="img" aria-label={`Exit risk ${score} out of 100`}>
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

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cn('card', className)}>{children}</section>;
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('skeleton', className)} />;
}
