import {
  ArrowDownRight,
  ArrowUpRight,
  ChevronRight,
  Clock3,
  KeyRound,
  LoaderCircle,
  Minus,
  Pause,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { cn, formatUsd, timeAgo } from '../lib/format';
import type { AgentState } from '../types';
import { DualScoreRings, SignalBadge, Skeleton } from './ui';

export function SignalCard({ state, now, onOpenAnalysis, onOpenSettings }: {
  state: AgentState;
  now: number;
  onOpenAnalysis: () => void;
  onOpenSettings: () => void;
}) {
  const analysis = state.currentAnalysis;
  const thinking = state.running && state.activity.activeAi > 0;

  return (
    <section className={cn('card signal-card', analysis && `signal-card-${analysis.action.toLowerCase()}`)}>
      <div className="signal-card-header">
        <div className="signal-card-title">
          <span className="ai-icon"><Sparkles size={16} /></span>
          <div><h2>Nemotron signal</h2><span>Autonomous entry & exit monitor</span></div>
        </div>
        {thinking ? (
          <span className="thinking-pill"><LoaderCircle size={12} className="spin" /> Thinking</span>
        ) : state.isDemo ? (
          <span className="demo-mini-badge">SIMULATED</span>
        ) : (
          <span className="ai-model-pill">DUAL AI</span>
        )}
      </div>

      {!analysis ? (
        state.initializing ? (
          <div className="signal-loading">
            <Skeleton className="signal-ring-skeleton" />
            <Skeleton className="line-skeleton wide" />
            <Skeleton className="line-skeleton" />
            <Skeleton className="block-skeleton" />
          </div>
        ) : (
          <div className="signal-setup-state">
            <div className="setup-orbit"><span>{state.running ? <KeyRound size={25} /> : <Pause size={25} />}</span></div>
            <SignalBadge action="HOLD" />
            <h3>{state.running ? 'Live AI needs your NVIDIA key' : 'Signal monitoring is paused'}</h3>
            <p>{state.running
              ? 'Bitcoin prices are being tracked. Connect Nemotron to turn each market snapshot into an explainable BUY or SELL assessment.'
              : 'Resume the background agent to begin evaluating potential Bitcoin entry and exit conditions.'}</p>
            {state.running && (
              <button type="button" className="button button-primary" onClick={onOpenSettings}><KeyRound size={15} /> Connect Nemotron</button>
            )}
            <small>Developer access is available from NVIDIA Build. Account limits apply.</small>
          </div>
        )
      ) : (
        <>
          <div className="dual-score-panel">
            <DualScoreRings
              buyScore={analysis.buyScore}
              sellScore={analysis.sellScore}
              size={88}
              buyThreshold={state.settings.buyThreshold}
              sellThreshold={state.settings.sellThreshold}
            />
          </div>
          <div className="signal-decision-block">
            <div className="decision-badge-row"><SignalBadge action={analysis.action} /><span>NEMOTRON VERDICT</span></div>
            <h3>{analysis.headline}</h3>
            <div className="confidence-line">
              <span>Confidence</span>
              <div><i style={{ width: `${analysis.confidence}%` }} /></div>
              <strong>{analysis.confidence}%</strong>
            </div>
          </div>
          <p className="signal-summary">{analysis.summary}</p>
          {state.pendingConfirmations > 0 && state.pendingSignalSide && (
            <div className={cn('confirmation-notice', state.pendingSignalSide === 'BUY' && 'buy-confirmation')}>
              <ShieldCheck size={15} />
              <span>{state.pendingSignalSide} confirmation {state.pendingConfirmations} of {state.settings.confirmationsRequired}</span>
            </div>
          )}
          <div className="factor-list">
            {analysis.factors.slice(0, 3).map((factor, index) => {
              const Icon = factor.sentiment === 'bullish' ? ArrowUpRight : factor.sentiment === 'bearish' ? ArrowDownRight : Minus;
              return (
                <div className="factor-row" key={`${factor.name}-${index}`}>
                  <span className={cn('factor-icon', factor.sentiment)}><Icon size={14} /></span>
                  <div><strong>{factor.name}</strong><span>{factor.detail}</span></div>
                </div>
              );
            })}
          </div>
          <div className="signal-card-footer">
            <div>
              <Clock3 size={13} />
              <span>{timeAgo(analysis.createdAt, now)}</span>
              <i>·</i>
              <span>{formatUsd(analysis.price)}</span>
            </div>
            <button type="button" onClick={onOpenAnalysis}>Full analysis <ChevronRight size={14} /></button>
          </div>
        </>
      )}
    </section>
  );
}
