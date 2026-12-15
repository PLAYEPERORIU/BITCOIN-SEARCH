import {
  Activity,
  Bell,
  BellRing,
  ChevronRight,
  KeyRound,
  LayoutDashboard,
  LineChart,
  Menu,
  Radar,
  Settings,
  Sparkles,
  Terminal,
  TrendingUp,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { api } from '../lib/api';
import { cn, formatClock, formatUsd, timeAgo } from '../lib/format';
import type { AgentState, PageId } from '../types';
import { Brand, StatusDot } from './ui';

const navigation: Array<{ id: PageId; label: string; icon: typeof Radar; group?: string }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard, group: 'MONITOR' },
  { id: 'signals', label: 'Live signals', icon: Radar },
  { id: 'history', label: 'Market history', icon: LineChart },
  { id: 'logs', label: 'Agent log', icon: Terminal, group: 'SYSTEM' },
];

const pageLabels: Record<PageId, string> = {
  overview: 'Overview',
  signals: 'Live signals',
  history: 'Market history',
  logs: 'Agent log',
};

export function Shell({ children, page, onNavigate, state, connected, now, onOpenSettings }: {
  children: ReactNode;
  page: PageId;
  onNavigate: (page: PageId) => void;
  state: AgentState | null;
  connected: boolean;
  now: number;
  onOpenSettings: () => void;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const notificationRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (event: MouseEvent) => {
      if (notificationRef.current && !notificationRef.current.contains(event.target as Node)) setNotificationsOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setNotificationsOpen(false);
        setMobileOpen(false);
      }
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', escape);
    };
  }, []);

  const navigate = (next: PageId) => {
    onNavigate(next);
    setMobileOpen(false);
  };

  const sidebar = (
    <>
      <div className="sidebar-brand"><Brand /></div>
      <nav className="sidebar-nav" aria-label="Main navigation">
        {navigation.map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.id}>
              {item.group && <div className="nav-group-label">{item.group}</div>}
              <button
                type="button"
                className={cn('nav-item', page === item.id && 'active')}
                onClick={() => navigate(item.id)}
                aria-current={page === item.id ? 'page' : undefined}
              >
                <Icon size={18} strokeWidth={1.8} />
                <span>{item.label}</span>
                {item.id === 'signals' && Boolean(state?.alerts.length) && (
                  <span className="nav-count">{state!.alerts.length}</span>
                )}
              </button>
            </div>
          );
        })}
      </nav>
      <div className="sidebar-bottom">
        <div className="nemotron-mini-card">
          <div className="mini-card-top">
            <span className="nvidia-mark"><Sparkles size={14} /></span>
            <span>Nemotron agent</span>
            <StatusDot status={state?.running ? state.nvidia.status : 'paused'} pulse={state?.running} />
          </div>
          <p>{state?.running ? 'Watching BTC in the background.' : 'Background monitor is paused.'}</p>
          <div className="mini-cadence">
            <span>{state?.modeConfig.label || 'Low'} mode</span>
            <strong>{state?.modeConfig.rpm || 10} <small>req/min</small></strong>
          </div>
          <div className="mini-bars" aria-hidden="true">
            {Array.from({ length: 18 }, (_, index) => <i key={index} className={index < (state?.mode === 'high' ? 18 : state?.mode === 'medium' ? 12 : 6) ? 'filled' : ''} />)}
          </div>
        </div>
        <button type="button" className="nav-item settings-nav" onClick={onOpenSettings}>
          <Settings size={18} strokeWidth={1.8} />
          <span>Settings</span>
          {!state?.nvidia.configured && <span className="settings-alert-dot" title="NVIDIA key not connected" />}
        </button>
        <div className="sidebar-footnote">
          <span className="shield-mini">✓</span>
          <span>Signals only. Never trades.</span>
        </div>
      </div>
    </>
  );

  return (
    <div className="app-shell">
      <aside className="sidebar">{sidebar}</aside>
      {mobileOpen && (
        <div className="mobile-sidebar-layer">
          <button className="drawer-scrim" aria-label="Close navigation" onClick={() => setMobileOpen(false)} />
          <aside className="sidebar mobile-sidebar">
            <button className="mobile-close icon-button" onClick={() => setMobileOpen(false)} aria-label="Close navigation"><X size={19} /></button>
            {sidebar}
          </aside>
        </div>
      )}
      <div className="workspace">
        <header className="topbar">
          <div className="topbar-left">
            <button className="mobile-menu icon-button" onClick={() => setMobileOpen(true)} aria-label="Open navigation"><Menu size={20} /></button>
            <span className="mobile-brand"><Brand compact /></span>
            <div className="breadcrumb">
              <span>Bitcoin workspace</span>
              <ChevronRight size={14} />
              <strong>{pageLabels[page]}</strong>
            </div>
          </div>
          <div className="topbar-right">
            <div className={cn('feed-pill', state?.isDemo && 'is-demo')}>
              <StatusDot status={state?.isDemo ? 'demo' : connected ? state?.coinmarketcap.status || 'connecting' : 'offline'} pulse={connected && !state?.isDemo} />
              <span>{state?.isDemo ? 'DEMO FEED' : connected ? (state?.coinmarketcap.status === 'online' ? 'LIVE MARKET' : 'CONNECTING') : 'RECONNECTING'}</span>
            </div>
            <span className="utc-clock">{formatClock(now)} <small>LOCAL</small></span>
            <div className="notification-wrap" ref={notificationRef}>
              <button
                type="button"
                className={cn('icon-button notification-button', notificationsOpen && 'is-active')}
                aria-label="Notifications"
                aria-expanded={notificationsOpen}
                onClick={() => setNotificationsOpen((open) => !open)}
              >
                <Bell size={19} />
                {Boolean(state?.unreadAlerts) && <span className="notification-badge">{state!.unreadAlerts}</span>}
              </button>
              {notificationsOpen && (
                <div className="notification-popover">
                  <div className="popover-header">
                    <div><BellRing size={16} /><strong>Buy & sell alerts</strong></div>
                    {Boolean(state?.unreadAlerts) && (
                      <button type="button" onClick={() => api.markAlertsRead().catch(() => {})}>Mark read</button>
                    )}
                  </div>
                  <div className="notification-list">
                    {state?.alerts.length ? state.alerts.slice(0, 5).map((alert) => (
                      <button type="button" className="notification-item" key={alert.id} onClick={() => { navigate('signals'); setNotificationsOpen(false); }}>
                        <span className={cn('alert-icon', alert.side === 'BUY' && 'alert-icon-buy')}>{alert.side === 'BUY' ? <TrendingUp size={16} /> : <Radar size={16} />}</span>
                        <span>
                          <strong>{alert.message}</strong>
                          <small>{alert.side} · {formatUsd(alert.price)} · Score {alert.score}/100 · {timeAgo(alert.createdAt, now)}</small>
                        </span>
                      </button>
                    )) : (
                      <div className="notification-empty">
                        <span><Activity size={20} /></span>
                        <strong>No trade alerts yet</strong>
                        <p>Nemotron will notify you here when your BUY or SELL rules are confirmed.</p>
                      </div>
                    )}
                  </div>
                  <button type="button" className="popover-footer" onClick={() => { setNotificationsOpen(false); onOpenSettings(); }}>
                    <KeyRound size={14} /> Alert & API settings <ChevronRight size={14} />
                  </button>
                </div>
              )}
            </div>
            <button type="button" className={cn('key-status-button', state?.nvidia.configured && 'is-connected')} onClick={onOpenSettings}>
              {state?.nvidia.configured ? <Sparkles size={15} /> : <KeyRound size={15} />}
              <span>{state?.nvidia.configured ? 'Nemotron connected' : 'Connect NVIDIA key'}</span>
            </button>
          </div>
        </header>
        <main className="main-content">{children}</main>
        <footer className="app-footer">
          <span>BITCOIN SEARCH <i>·</i> Market intelligence, not financial advice.</span>
          <span>CoinMarketCap data <i>·</i> NVIDIA Nemotron reasoning <i>·</i> No automated trading</span>
        </footer>
      </div>
    </div>
  );
}
