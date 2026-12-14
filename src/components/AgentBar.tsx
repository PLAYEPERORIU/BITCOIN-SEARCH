import { Info, LoaderCircle, Pause, Play, RefreshCw, Zap } from 'lucide-react';
import { cn } from '../lib/format';
import type { AgentState, MonitoringMode } from '../types';
import { StatusDot } from './ui';

export function AgentBar({ state, now, busy, onControl, onMode, onAnalyze }: {
  state: AgentState;
  now: number;
  busy: string | null;
  onControl: (running: boolean) => void;
  onMode: (mode: MonitoringMode) => void;
  onAnalyze: () => void;
}) {
  const nextIn = state.activity.nextCheckAt
    ? Math.max(0, Math.ceil((Date.parse(state.activity.nextCheckAt) - now) / 1000))
    : null;
  const aiStatus = state.isDemo
    ? 'Simulated cadence'
    : state.nvidia.configured
      ? `${state.activity.rollingAiRpm}/${state.modeConfig.rpm} AI req/min`
      : `${state.activity.rollingPriceRpm}/${state.modeConfig.rpm} price req/min · AI key needed`;

  return (
    <section className={cn('agent-bar', !state.running && 'is-paused')} aria-label="Background agent controls">
      <div className="agent-state-block">
        <button
          type="button"
          className={cn('agent-power', state.running && 'is-running')}
          onClick={() => onControl(!state.running)}
          disabled={busy === 'control'}
          aria-label={state.running ? 'Pause background agent' : 'Resume background agent'}
          title={state.running ? 'Pause background agent' : 'Resume background agent'}
        >
          {busy === 'control' ? <LoaderCircle size={19} className="spin" /> : state.running ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}
        </button>
        <div>
          <div className="agent-state-title">
            <strong>{state.running ? 'Background agent is active' : 'Background agent is paused'}</strong>
            <StatusDot status={state.running ? 'online' : 'paused'} pulse={state.running} />
          </div>
          <span>{state.running ? `Server-side monitoring · Next check ${nextIn !== null ? `in ${nextIn}s` : 'scheduled'}` : 'Resume to continue market checks'}</span>
        </div>
      </div>
      <div className="agent-divider" />
      <div className="mode-control-wrap">
        <div className="mode-label">
          <span>MONITORING SPEED</span>
          <span className="tooltip-anchor" tabIndex={0}>
            <Info size={13} />
            <span className="custom-tooltip">Higher frequency evaluates more market snapshots and can react sooner. It does not guarantee better decisions. Your NVIDIA account rate limits still apply.</span>
          </span>
        </div>
        <div className="mode-segments" role="group" aria-label="Monitoring speed">
          {state.modes.map((mode) => (
            <button
              type="button"
              key={mode.id}
              className={cn(state.mode === mode.id && 'active', mode.id === 'high' && 'high-mode')}
              aria-pressed={state.mode === mode.id}
              disabled={busy === 'mode'}
              onClick={() => onMode(mode.id)}
            >
              {mode.id === 'high' && <Zap size={12} fill="currentColor" />}
              <span>{mode.label}</span>
              <small>{mode.rpm} rpm</small>
            </button>
          ))}
        </div>
      </div>
      <div className="agent-bar-end">
        <div className="actual-rate">
          <span>{aiStatus}</span>
          <small>{state.isDemo ? 'Nemotron is not called in demo' : state.nvidia.status === 'rate_limited' ? 'Provider cooldown active' : 'Rolling 60-second window'}</small>
        </div>
        <button type="button" className="button button-secondary check-now-button" onClick={onAnalyze} disabled={!state.running || busy === 'analyze' || state.initializing}>
          <RefreshCw size={15} className={busy === 'analyze' ? 'spin' : ''} />
          <span>Check now</span>
        </button>
      </div>
    </section>
  );
}
