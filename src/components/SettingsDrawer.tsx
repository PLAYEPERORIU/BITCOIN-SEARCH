import {
  BellRing,
  Check,
  ChevronRight,
  Database,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  LoaderCircle,
  LockKeyhole,
  Minus,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { useEffect, useState, type CSSProperties, type FormEvent } from 'react';
import { cn } from '../lib/format';
import type { AgentSettings, AgentState } from '../types';
import { StatusDot, Toggle } from './ui';

const models = [
  { id: 'nvidia/llama-3.3-nemotron-super-49b-v1', label: 'Nemotron Super 49B', note: 'Recommended · balanced reasoning' },
  { id: 'nvidia/nemotron-3-nano-30b-a3b', label: 'Nemotron 3 Nano 30B', note: 'Fast · lower latency when available' },
  { id: 'nvidia/llama-3.1-nemotron-70b-instruct', label: 'Nemotron 70B Instruct', note: 'Legacy · broader NVIDIA account support' },
];

const profiles: Array<{ id: AgentSettings['riskProfile']; label: string; description: string }> = [
  { id: 'protective', label: 'Protective', description: 'Safer entries, earlier exits' },
  { id: 'balanced', label: 'Balanced', description: 'Signal quality + speed' },
  { id: 'patient', label: 'Patient', description: 'Stronger trend alignment' },
];

function ThresholdControl({ id, label, value, tone, onChange }: {
  id: string;
  label: string;
  value: number;
  tone: 'buy' | 'sell';
  onChange: (value: number) => void;
}) {
  return (
    <div className={cn('threshold-control', `threshold-${tone}`)}>
      <div className="threshold-heading">
        <label htmlFor={id}><i />{label}</label>
        <strong>{value}<small>/100</small></strong>
      </div>
      <input
        id={id}
        className="range-input"
        type="range"
        min="50"
        max="95"
        step="1"
        value={value}
        style={{ '--range-progress': `${((value - 50) / 45) * 100}%` } as CSSProperties}
        onChange={(event) => onChange(Number(event.target.value))}
      />
      <div className="range-labels"><span>More sensitive · 50</span><span>Stricter · 95</span></div>
    </div>
  );
}

export function SettingsDrawer({ open, state, busy, onClose, onConnect, onDisconnect, onSave, browserNotifications, soundEnabled, onBrowserNotifications, onSoundEnabled, onTestNotification }: {
  open: boolean;
  state: AgentState | null;
  busy: string | null;
  onClose: () => void;
  onConnect: (key: string, model: string) => Promise<unknown>;
  onDisconnect: () => Promise<unknown>;
  onSave: (settings: Partial<AgentSettings>) => Promise<unknown>;
  browserNotifications: boolean;
  soundEnabled: boolean;
  onBrowserNotifications: (enabled: boolean) => Promise<void>;
  onSoundEnabled: (enabled: boolean) => void;
  onTestNotification: () => void;
}) {
  const [apiKey, setApiKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [model, setModel] = useState(models[0].id);
  const [draft, setDraft] = useState<AgentSettings | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (open && state) {
      setDraft({ ...state.settings });
      setModel(state.nvidia.model);
      setApiKey('');
      setLocalError(null);
      setSaved(false);
    }
  }, [open, state?.settings.buyThreshold, state?.settings.sellThreshold, state?.settings.confirmationsRequired, state?.settings.cooldownMinutes, state?.settings.riskProfile]);

  useEffect(() => {
    if (!open) return;
    const escape = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    document.addEventListener('keydown', escape);
    document.body.classList.add('modal-open');
    return () => {
      document.removeEventListener('keydown', escape);
      document.body.classList.remove('modal-open');
    };
  }, [open, onClose]);

  if (!open || !state || !draft) return null;

  const connect = async (event: FormEvent) => {
    event.preventDefault();
    setLocalError(null);
    if (!state.nvidia.configured && apiKey.trim().length < 20) {
      setLocalError('Paste your private NVIDIA API key (usually starting with nvapi-).');
      return;
    }
    try {
      await onConnect(apiKey.trim(), model);
      setApiKey('');
    } catch (reason) {
      setLocalError(reason instanceof Error ? reason.message : 'Could not save NVIDIA connection.');
    }
  };

  const saveRules = async () => {
    setLocalError(null);
    try {
      await onSave(draft);
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } catch (reason) {
      setLocalError(reason instanceof Error ? reason.message : 'Could not save signal rules.');
    }
  };

  const toggleNotifications = async (enabled: boolean) => {
    setLocalError(null);
    try {
      await onBrowserNotifications(enabled);
    } catch (reason) {
      setLocalError(reason instanceof Error ? reason.message : 'Browser notifications could not be enabled.');
    }
  };

  return (
    <div className="drawer-layer">
      <button type="button" className="drawer-scrim" onClick={onClose} aria-label="Close settings" />
      <aside className="settings-drawer" role="dialog" aria-modal="true" aria-labelledby="settings-title">
        <div className="drawer-header">
          <div><span className="eyebrow">WORKSPACE PREFERENCES</span><h2 id="settings-title">Settings</h2></div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close settings"><X size={20} /></button>
        </div>
        <div className="drawer-body">
          {localError && <div className="inline-error" role="alert">{localError}</div>}
          <section className="settings-section">
            <div className="settings-section-title"><span>01</span><div><h3>Data & AI connections</h3><p>Public market data. Private AI credentials.</p></div></div>
            <div className="connection-row">
              <span className="connection-logo cmc-logo"><Database size={18} /></span>
              <div><strong>CoinMarketCap</strong><span>Public Bitcoin web endpoint</span></div>
              <span className="no-key-badge"><Check size={12} /> No key needed</span>
            </div>
            <form className="nvidia-form" onSubmit={connect}>
              <div className="connection-row nvidia-connection-heading">
                <span className="connection-logo nvidia-logo"><Sparkles size={18} /></span>
                <div><strong>NVIDIA Nemotron</strong><span>{state.nvidia.configured ? `${state.nvidia.keyPreview} · ${state.nvidia.keySource}` : 'NVIDIA AI Console / Build key'}</span></div>
                <StatusDot status={state.nvidia.status} />
              </div>
              <label className="field-label" htmlFor="nvidia-key">Private API key</label>
              <div className="secret-input-wrap">
                <KeyRound size={16} />
                <input
                  id="nvidia-key"
                  type={showKey ? 'text' : 'password'}
                  value={apiKey}
                  onChange={(event) => setApiKey(event.target.value)}
                  placeholder={state.nvidia.configured ? 'Leave blank to keep the current key' : 'nvapi-••••••••••••••••••••'}
                  autoComplete="off"
                  spellCheck={false}
                />
                <button type="button" onClick={() => setShowKey((show) => !show)} aria-label={showKey ? 'Hide API key' : 'Show API key'}>{showKey ? <EyeOff size={16} /> : <Eye size={16} />}</button>
              </div>
              <label className="field-label" htmlFor="nvidia-model">Nemotron model</label>
              <div className="select-wrap">
                <select id="nvidia-model" value={model} onChange={(event) => setModel(event.target.value)}>
                  {!models.some((item) => item.id === model) && <option value={model}>{model}</option>}
                  {models.map((item) => <option key={item.id} value={item.id}>{item.label} — {item.note}</option>)}
                </select>
                <ChevronRight size={15} />
              </div>
              <div className="security-note"><LockKeyhole size={14} /><span>Held in server memory only. Never saved to the public <code>.env</code> or browser storage.</span></div>
              <div className="connection-actions">
                <button type="submit" className="button button-primary" disabled={busy === 'nvidia'}>
                  {busy === 'nvidia' ? <LoaderCircle size={15} className="spin" /> : <Sparkles size={15} />}
                  {state.nvidia.configured ? 'Update connection' : 'Connect Nemotron'}
                </button>
                {state.nvidia.configured && (
                  <button type="button" className="button button-danger-ghost" disabled={busy === 'nvidia'} onClick={() => onDisconnect().catch((reason) => setLocalError(reason.message))}><Trash2 size={14} /> Disconnect</button>
                )}
              </div>
              <a className="console-link" href="https://build.nvidia.com/" target="_blank" rel="noreferrer">Get a developer key from NVIDIA Build <ExternalLink size={12} /></a>
            </form>
          </section>

          <section className="settings-section">
            <div className="settings-section-title"><span>02</span><div><h3>Buy & sell signal rules</h3><p>Set independent entry and exit thresholds.</p></div></div>
            <div className="dual-threshold-controls">
              <ThresholdControl id="buy-threshold" label="Buy setup threshold" value={draft.buyThreshold} tone="buy" onChange={(buyThreshold) => setDraft({ ...draft, buyThreshold })} />
              <ThresholdControl id="sell-threshold" label="Sell score threshold" value={draft.sellThreshold} tone="sell" onChange={(sellThreshold) => setDraft({ ...draft, sellThreshold })} />
            </div>
            <span className="field-label">Analysis profile</span>
            <div className="profile-options">
              {profiles.map((profile) => (
                <button type="button" key={profile.id} className={cn('profile-option', draft.riskProfile === profile.id && 'active')} onClick={() => setDraft({ ...draft, riskProfile: profile.id })}>
                  <span>{draft.riskProfile === profile.id ? <Check size={12} /> : null}</span>
                  <strong>{profile.label}</strong>
                  <small>{profile.description}</small>
                </button>
              ))}
            </div>
            <div className="rule-grid">
              <div className="rule-field">
                <label>Confirmations</label>
                <div className="stepper">
                  <button type="button" aria-label="Fewer confirmations" disabled={draft.confirmationsRequired <= 1} onClick={() => setDraft({ ...draft, confirmationsRequired: draft.confirmationsRequired - 1 })}><Minus size={14} /></button>
                  <strong>{draft.confirmationsRequired}<small>checks</small></strong>
                  <button type="button" aria-label="More confirmations" disabled={draft.confirmationsRequired >= 5} onClick={() => setDraft({ ...draft, confirmationsRequired: draft.confirmationsRequired + 1 })}><Plus size={14} /></button>
                </div>
              </div>
              <div className="rule-field">
                <label htmlFor="cooldown">Cooldown per side</label>
                <div className="select-wrap compact-select">
                  <select id="cooldown" value={draft.cooldownMinutes} onChange={(event) => setDraft({ ...draft, cooldownMinutes: Number(event.target.value) })}>
                    {[5, 15, 30, 60, 120].map((minutes) => <option key={minutes} value={minutes}>{minutes} minutes</option>)}
                  </select>
                  <ChevronRight size={14} />
                </div>
              </div>
            </div>
            <p className="rule-explainer"><ShieldCheck size={14} /> BUY and SELL alerts each require consecutive matching decisions. Cooldowns are tracked independently.</p>
            <button type="button" className="button button-secondary save-rules-button" onClick={saveRules} disabled={busy === 'settings'}>
              {saved ? <Check size={15} /> : null}{busy === 'settings' ? 'Saving…' : saved ? 'Rules saved' : 'Save signal rules'}
            </button>
          </section>

          <section className="settings-section">
            <div className="settings-section-title"><span>03</span><div><h3>Notifications</h3><p>Choose how confirmed alerts reach you.</p></div></div>
            <div className="preference-row">
              <span className="preference-icon"><BellRing size={17} /></span>
              <div><strong>Browser notifications</strong><span>Native alerts while this app is open</span></div>
              <Toggle checked={browserNotifications} onChange={toggleNotifications} label="Browser notifications" />
            </div>
            <div className="preference-row">
              <span className="preference-icon"><Volume2 size={17} /></span>
              <div><strong>Alert sound</strong><span>Distinct tones for BUY and SELL signals</span></div>
              <Toggle checked={soundEnabled} onChange={onSoundEnabled} label="Alert sound" />
            </div>
            <button type="button" className="text-button test-notification" onClick={onTestNotification}>Send a test notification <ChevronRight size={14} /></button>
          </section>
          <div className="settings-disclaimer">BITCOIN SEARCH v1.0 · For informational purposes only. AI analysis can be wrong and does not guarantee profitable outcomes. No orders are placed.</div>
        </div>
      </aside>
    </div>
  );
}
