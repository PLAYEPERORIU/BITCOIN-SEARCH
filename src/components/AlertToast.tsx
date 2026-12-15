import { ArrowRight, BellRing, TrendingUp, X } from 'lucide-react';
import { cn, formatUsd } from '../lib/format';
import type { SignalAlert } from '../types';

export function AlertToast({ alert, onClose, onView }: { alert: SignalAlert; onClose: () => void; onView: () => void }) {
  const isBuy = alert.side === 'BUY';
  return (
    <div className={cn('alert-toast', isBuy ? 'alert-toast-buy' : 'alert-toast-sell')} role="alert">
      <span className="alert-toast-icon">{isBuy ? <TrendingUp size={21} /> : <BellRing size={21} />}</span>
      <div>
        <span className="eyebrow">{isBuy ? 'CONFIRMED ENTRY SIGNAL' : 'CONFIRMED EXIT SIGNAL'}</span>
        <strong>{alert.message}</strong>
        <p>BTC {formatUsd(alert.price)} · {isBuy ? 'Buy setup' : 'Exit risk'} {alert.score}/100 · {alert.confidence}% confidence</p>
        <button type="button" onClick={onView}>Review signal <ArrowRight size={14} /></button>
      </div>
      <button type="button" className="toast-close" onClick={onClose} aria-label="Dismiss alert"><X size={17} /></button>
    </div>
  );
}
