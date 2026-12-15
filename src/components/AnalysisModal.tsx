import { ArrowDownRight, ArrowUpRight, Check, Copy, Minus, ShieldAlert, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { cn, formatFullDate, formatNumber, formatUsd } from '../lib/format';
import type { Analysis } from '../types';
import { DualScoreRings, SignalBadge } from './ui';

export function AnalysisModal({ analysis, onClose }: { analysis: Analysis | null; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!analysis) return;
    setCopied(false);
    const escape = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    document.addEventListener('keydown', escape);
    document.body.classList.add('modal-open');
    return () => {
      document.removeEventListener('keydown', escape);
      document.body.classList.remove('modal-open');
    };
  }, [analysis, onClose]);

  if (!analysis) return null;
  const copy = async () => {
    const text = `BITCOIN SEARCH — ${analysis.action}\nBuy setup: ${analysis.buyScore}/100 · Exit risk: ${analysis.sellScore}/100\n${analysis.headline}\n\n${analysis.summary}\n\nBTC: ${formatUsd(analysis.price)}\nObserved: ${formatFullDate(analysis.marketTimestamp)}`;
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="modal-layer">
      <button type="button" className="drawer-scrim" onClick={onClose} aria-label="Close analysis" />
      <div className="analysis-modal" role="dialog" aria-modal="true" aria-labelledby="analysis-title">
        <div className="modal-header">
          <div><span className="eyebrow">NEMOTRON DECISION #{analysis.sequence}</span><h2 id="analysis-title">Market analysis</h2></div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close analysis"><X size={20} /></button>
        </div>
        <div className="analysis-modal-body">
          {analysis.isDemo && <div className="demo-modal-note">SIMULATED PREVIEW — This example did not call NVIDIA Nemotron and is not a live market recommendation.</div>}
          <div className="analysis-verdict-block dual-analysis-verdict">
            <DualScoreRings buyScore={analysis.buyScore} sellScore={analysis.sellScore} size={92} />
            <div>
              <SignalBadge action={analysis.action} />
              <h3>{analysis.headline}</h3>
              <p>Bitcoin observed at <strong>{formatUsd(analysis.price)}</strong></p>
            </div>
          </div>
          <div className="analysis-metrics">
            <div><span>Confidence</span><strong>{analysis.confidence}%</strong></div>
            <div><span>Latency</span><strong>{analysis.isDemo ? 'Demo' : `${(analysis.latencyMs / 1000).toFixed(2)}s`}</strong></div>
            <div><span>Tokens used</span><strong>{analysis.isDemo ? '—' : formatNumber(analysis.tokens)}</strong></div>
          </div>
          <section className="analysis-section">
            <h4>Nemotron reasoning</h4>
            <p className="analysis-reasoning">{analysis.summary}</p>
          </section>
          <section className="analysis-section">
            <h4>Contributing factors</h4>
            <div className="modal-factor-grid">
              {analysis.factors.map((factor, index) => {
                const Icon = factor.sentiment === 'bullish' ? ArrowUpRight : factor.sentiment === 'bearish' ? ArrowDownRight : Minus;
                return (
                  <div className="modal-factor" key={`${factor.name}-${index}`}>
                    <span className={cn('factor-icon', factor.sentiment)}><Icon size={15} /></span>
                    <div><strong>{factor.name}</strong><p>{factor.detail}</p></div>
                  </div>
                );
              })}
            </div>
          </section>
          <section className="analysis-section invalidation-box">
            <ShieldAlert size={17} />
            <div><h4>What would change this view</h4><p>{analysis.invalidation}</p></div>
          </section>
          <div className="analysis-meta">
            <div><span>Observed</span><strong>{formatFullDate(analysis.marketTimestamp)}</strong></div>
            <div><span>Model</span><strong>{analysis.model}</strong></div>
          </div>
        </div>
        <div className="modal-footer">
          <span>Informational analysis · Not financial advice</span>
          <div><button type="button" className="button button-secondary" onClick={copy}>{copied ? <Check size={15} /> : <Copy size={15} />}{copied ? 'Copied' : 'Copy summary'}</button><button type="button" className="button button-primary" onClick={onClose}>Done</button></div>
        </div>
      </div>
    </div>
  );
}
