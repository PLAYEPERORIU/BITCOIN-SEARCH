import { ArrowRight, BellRing, X } from 'lucide-react';
import { formatUsd } from '../lib/format';
import type { SellAlert } from '../types';

export function AlertToast({ alert, onClose, onView }: { alert: SellAlert; onClose: () => void; onView: () => void }) {
  return (
    <div className="alert-toast" role="alert">
      <span className="alert-toast-icon"><BellRing size={21} /></span>
      <div>
        <span className="eyebrow">CONFIRMED EXIT SIGNAL</span>
        <strong>{alert.message}</strong>
        <p>BTC {formatUsd(alert.price)} · Exit risk {alert.sellScore}/100 · {alert.confidence}% confidence</p>
        <button type="button" onClick={onView}>Review signal <ArrowRight size={14} /></button>
      </div>
      <button type="button" className="toast-close" onClick={onClose} aria-label="Dismiss alert"><X size={17} /></button>
    </div>
  );
}
